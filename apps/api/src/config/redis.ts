import { Redis } from "ioredis";
import { logger } from "../infrastructure/logger.js";
import { getEnv } from "./env.js";

let redisClient: Redis | null = null;
let isRedisAvailable = false;

/**
 * Get or initialize the centralized Redis singleton client.
 * Configured with exponential backoff, TLS awareness, and defensive error handling.
 */
export function getRedisClient(): Redis {
  if (redisClient) {
    return redisClient;
  }

  const env = getEnv();
  const redisUrl = env.REDIS_URL;

  // Sanitize Redis URL for logging (strip password)
  const sanitizedUrl = redisUrl.replace(/\/\/:([^@]+)@/, "//:***@");
  logger.info({ url: sanitizedUrl }, "Initializing Redis connection...");

  redisClient = new Redis(redisUrl, {
    maxRetriesPerRequest: 1, // Fail fast so application logic can fall back immediately
    enableReadyCheck: true,
    connectTimeout: 5000,
    retryStrategy: (times) => {
      if (times > 10) {
        logger.warn({ times }, "Redis max reconnect attempts reached. Operating in degraded fallback mode.");
        return null; // Stop retrying automatically; let application fallback take over
      }
      const delay = Math.min(times * 200, 3000);
      return delay;
    },
    reconnectOnError: (err) => {
      const targetErrors = ["READONLY", "ETIMEDOUT"];
      return targetErrors.some((target) => err.message.includes(target));
    },
  });

  redisClient.on("connect", () => {
    logger.info("Redis socket connected");
  });

  redisClient.on("ready", () => {
    isRedisAvailable = true;
    logger.info("Redis client ready to receive commands");
  });

  redisClient.on("error", (err) => {
    isRedisAvailable = false;
    // Defensive logging: log error message without dumping full connection strings or credentials
    logger.warn({ message: err.message, name: err.name }, "Redis connection warning; falling back to authoritative database/local limiter.");
  });

  redisClient.on("close", () => {
    isRedisAvailable = false;
    logger.warn("Redis connection closed");
  });

  redisClient.on("reconnecting", () => {
    logger.info("Redis attempting reconnection...");
  });

  return redisClient;
}

/**
 * Check if Redis is currently reachable and responsive
 */
export function isRedisConnected(): boolean {
  return isRedisAvailable && redisClient?.status === "ready";
}

/**
 * Gracefully close the Redis client connection
 */
export async function disconnectRedis(): Promise<void> {
  if (redisClient) {
    logger.info("Disconnecting Redis client...");
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    } finally {
      redisClient = null;
      isRedisAvailable = false;
      logger.info("Redis client disconnected");
    }
  }
}

// ============================================================================
// NEGATIVE REVOCATION CACHE INTERFACE (STRICT REJECTION ACCELERATOR ONLY)
// ============================================================================

const REVOKED_FAMILY_PREFIX = "family:revoked:";

/**
 * Cache a revoked session family ID as a negative rejection accelerator.
 * TTL defaults to 900 seconds (15 minutes), covering the maximum access token lifespan.
 */
export async function markFamilyRevokedInRedis(familyId: string, ttlSeconds = 900): Promise<void> {
  try {
    const client = getRedisClient();
    if (!isRedisConnected()) {
      return;
    }
    const key = `${REVOKED_FAMILY_PREFIX}${familyId}`;
    await client.set(key, "1", "EX", ttlSeconds);
  } catch (err) {
    // Fail-safe: Redis is an accelerator; MongoDB remains authoritative
    logger.warn({ err, familyId }, "Failed to write revocation key to Redis. MongoDB remains authoritative.");
  }
}

/**
 * Fast-path check if a session family is known to be revoked in Redis.
 * INVARIANT: Returning false is NEVER proof of validity; it only means "no negative cache hit".
 * When false, the caller MUST verify against MongoDB's authoritative SessionFamily record.
 */
export async function isFamilyRevokedInRedis(familyId: string): Promise<boolean> {
  try {
    const client = getRedisClient();
    if (!isRedisConnected()) {
      return false; // No fast-path rejection available; caller must query MongoDB
    }
    const key = `${REVOKED_FAMILY_PREFIX}${familyId}`;
    const result = await client.exists(key);
    return result === 1;
  } catch {
    return false; // On Redis error, fall back to MongoDB check
  }
}

/**
 * Atomically mark an OAuth state as consumed using Redis SET NX.
 * Returns true if successfully consumed, false if replayed.
 */
export async function consumeOAuthStateInRedis(state: string, ttlSeconds = 600): Promise<boolean> {
  try {
    const client = getRedisClient();
    if (!isRedisConnected()) {
      return true; // Redis unavailable; cookie clearance provides baseline defense
    }
    const key = `oauth:consumed:${state}`;
    const result = await client.set(key, "1", "EX", ttlSeconds, "NX");
    return result === "OK";
  } catch {
    return true;
  }
}

// ============================================================================
// RATE LIMITING PRIMITIVE (ATOMIC SLIDING WINDOW INCR)
// ============================================================================

const RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
if ttl == -1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

/**
 * Atomically increment an IP or action counter with an expiration window using Lua script.
 * Returns null if Redis is unavailable, signaling the caller to use the in-memory fallback.
 */
export async function incrementRateLimitInRedis(
  key: string,
  windowSeconds: number
): Promise<{ count: number; ttl: number } | null> {
  try {
    const client = getRedisClient();
    if (!isRedisConnected()) {
      return null;
    }

    const fullKey = `rl:${key}`;
    const result = (await client.eval(
      RATE_LIMIT_LUA,
      1,
      fullKey,
      windowSeconds
    )) as [number, number] | null;

    if (!result || result.length < 2) {
      return null;
    }

    const count = Number(result[0]);
    const ttl = Number(result[1]);

    return { count, ttl: ttl > 0 ? ttl : windowSeconds };
  } catch {
    return null; // Return null so middleware safely uses in-memory local fallback
  }
}

// ============================================================================
// JUDGE WORKER QUEUE INTERFACE
// ============================================================================

export const JUDGE_QUEUE_NAME = "skillhill:judge:queue";

/**
 * Push a submission ID to the judge queue in Redis.
 * Returns true if enqueued in Redis, false if Redis is unavailable.
 */
export async function pushJudgeJob(submissionId: string): Promise<boolean> {
  try {
    const client = getRedisClient();
    if (!isRedisConnected()) {
      return false;
    }
    await client.rpush(JUDGE_QUEUE_NAME, submissionId);
    return true;
  } catch (err) {
    logger.warn({ err, submissionId }, "Failed to push judge job to Redis; falling back to DB polling");
    return false;
  }
}



