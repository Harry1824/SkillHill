import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

const workerEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z.string().default("mongodb://localhost:27017/skillhill"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  JUDGE_CONCURRENCY: z.coerce.number().int().positive().default(2),
  JUDGE_DEFAULT_TIMEOUT_MS: z.coerce.number().int().min(500).max(10000).default(2000),
  JUDGE_MAX_MEMORY_MB: z.coerce.number().int().min(64).max(1024).default(256),
  JUDGE_CPU_QUOTA: z.coerce.number().min(0.2).max(4.0).default(1.0),
  JUDGE_ISOLATION_REQUIRED: z.coerce.boolean().default(false),
  DOCKER_HOST: z.string().optional(),
});

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

let cachedWorkerEnv: WorkerEnv | null = null;

export function getWorkerEnv(): WorkerEnv {
  if (!cachedWorkerEnv) {
    const result = workerEnvSchema.safeParse(process.env);
    if (!result.success) {
      const errorDetails = result.error.errors
        .map((e) => `  - ${e.path.join(".")}: ${e.message}`)
        .join("\n");
      throw new Error(`[CRITICAL] Invalid Judge Worker configuration:\n${errorDetails}`);
    }
    cachedWorkerEnv = result.data;
  }
  return cachedWorkerEnv;
}
