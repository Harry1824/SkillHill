import mongoose from "mongoose";
import { Redis } from "ioredis";
import pino from "pino";
import { getWorkerEnv } from "./config/worker-env.js";
import { DEFAULT_SANDBOX_POLICY } from "./sandbox/sandbox-types.js";
import { JudgeProcessor } from "./processor/judge-processor.js";
import { Submission } from "./models/submission.model.js";

const env = getWorkerEnv();

const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : "info",
  transport:
    env.NODE_ENV === "development"
      ? {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "HH:MM:ss Z",
            ignore: "pid,hostname",
          },
        }
      : undefined,
});

export const JUDGE_QUEUE_NAME = "skillhill:judge:queue";

export async function recoverStaleSubmissions(staleAgeMs = 30000): Promise<number> {
  const staleThreshold = new Date(Date.now() - staleAgeMs);
  const staleSubmissions = await Submission.find({
    verdict: "running",
    updatedAt: { $lt: staleThreshold },
  }).limit(20).exec();

  let count = 0;
  for (const sub of staleSubmissions) {
    count++;
    const retries = (sub.retryCount || 0) + 1;
    if (retries > 2) {
      sub.verdict = "system_error";
      sub.compilationError = "Execution timed out or worker crashed repeatedly during evaluation";
      await sub.save();
    } else {
      sub.verdict = "queued";
      sub.retryCount = retries;
      await sub.save();
    }
  }
  return count;
}

export async function startJudgeWorker() {
  logger.info(
    {
      environment: env.NODE_ENV,
      concurrency: env.JUDGE_CONCURRENCY,
      sandboxPolicy: {
        networkMode: DEFAULT_SANDBOX_POLICY.networkMode,
        readOnly: DEFAULT_SANDBOX_POLICY.readOnlyRoot,
        memoryCapMb: DEFAULT_SANDBOX_POLICY.memoryLimitMb,
        cpuQuota: DEFAULT_SANDBOX_POLICY.cpuQuota,
        nonRootUser: `${DEFAULT_SANDBOX_POLICY.userUid}:${DEFAULT_SANDBOX_POLICY.userGid}`,
      },
    },
    "SkillHill Judge Worker daemon initialized in isolated runtime"
  );

  // 1. Connect to MongoDB
  try {
    await mongoose.connect(env.MONGODB_URI);
    logger.info("Judge Worker connected to MongoDB");
  } catch (err) {
    logger.error({ err }, "Judge Worker failed to connect to MongoDB");
    throw err;
  }

  // 2. Initialize Redis client defensively
  let redisClient: Redis | null = null;
  try {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 4000,
      retryStrategy: () => null, // don't block worker loop on Redis failure
    });
    redisClient.on("error", () => {
      // Redis unavailable; falling back to MongoDB polling
    });
  } catch {
    redisClient = null;
  }

  const processor = new JudgeProcessor();
  let isRunning = true;

  // Processing loop
  const processNextJob = async () => {
    while (isRunning) {
      let submissionId: string | null = null;

      // Check Redis queue if available
      if (redisClient && redisClient.status === "ready") {
        try {
          const item = await redisClient.lpop(JUDGE_QUEUE_NAME);
          if (item) {
            submissionId = item;
          }
        } catch {
          // Redis read failed, fall through to MongoDB
        }
      }

      // Fallback: poll MongoDB for any pending/queued submissions
      if (!submissionId) {
        try {
          const queued = await Submission.findOne({ verdict: "queued" })
            .sort({ createdAt: 1 })
            .select("_id")
            .lean()
            .exec();

          if (queued) {
            submissionId = (queued as any)._id.toString();
          }
        } catch {
          // DB error
        }
      }

      if (submissionId) {
        try {
          await processor.processSubmission(submissionId);
        } catch (procErr) {
          logger.error({ procErr, submissionId }, "Error processing submission");
        }
      } else {
        // No work found; pause briefly before checking again
        await new Promise((res) => setTimeout(res, 500));
      }
    }
  };

  // Periodic recovery loop for stuck/crashed "running" submissions
  const recoverStaleJobs = async () => {
    try {
      const recovered = await recoverStaleSubmissions(30000);
      if (recovered > 0) {
        logger.info({ recovered }, "Recovered stale running submissions");
      }
    } catch {
      // recovery error, ignore and continue
    }
  };

  // Run stale recovery every 10 seconds
  const recoveryInterval = setInterval(() => {
    if (isRunning) {
      recoverStaleJobs().catch(() => {});
    }
  }, 10000);

  // Launch worker concurrency loops
  const workers = Array.from({ length: env.JUDGE_CONCURRENCY }, () => processNextJob());

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Gracefully stopping Judge Worker...`);
    isRunning = false;
    clearInterval(recoveryInterval);
    try {
      if (redisClient) {
        await redisClient.quit().catch(() => {});
      }
      await mongoose.disconnect().catch(() => {});
    } finally {
      process.exit(0);
    }
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  await Promise.all(workers);
}

if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
  startJudgeWorker().catch((err) => {
    // eslint-disable-next-line no-console
    console.error("Fatal error during Judge Worker startup:", err);
    process.exit(1);
  });
}
