import type { Request, Response, NextFunction } from "express";
import { incrementRateLimitInRedis } from "../config/redis.js";
import { AppError } from "./error-handler.js";

export interface RateLimiterOptions {
  windowSeconds: number;
  maxRequests: number;
  keyPrefix: string;
  message?: string;
}

interface InMemoryRecord {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, InMemoryRecord>();

// Periodic in-memory store pruning (unref'd to prevent keeping event loop open)
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of memoryStore.entries()) {
    if (record.resetAt <= now) {
      memoryStore.delete(key);
    }
  }
}, 60000).unref();

export function rateLimiter(options: RateLimiterOptions) {
  const { windowSeconds, maxRequests, keyPrefix, message } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // In test environment, skip rate limiting unless specifically testing rate limits
    if (process.env.NODE_ENV === "test" && !req.headers["x-test-rate-limit"]) {
      return next();
    }

    const clientIp = req.ip || req.socket.remoteAddress || "127.0.0.1";
    const key = `${keyPrefix}:${clientIp}`;

    try {
      // 1. Try Redis counter first
      const redisResult = await incrementRateLimitInRedis(key, windowSeconds);

      let currentCount: number;
      let ttlSeconds: number;

      if (redisResult !== null) {
        currentCount = redisResult.count;
        ttlSeconds = redisResult.ttl;
      } else {
        // 2. In-memory fallback if Redis is disconnected or unavailable
        const now = Date.now();
        const record = memoryStore.get(key);

        if (!record || record.resetAt <= now) {
          memoryStore.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
          currentCount = 1;
          ttlSeconds = windowSeconds;
        } else {
          record.count += 1;
          currentCount = record.count;
          ttlSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
        }
      }

      const remaining = Math.max(0, maxRequests - currentCount);
      res.setHeader("X-RateLimit-Limit", maxRequests.toString());
      res.setHeader("X-RateLimit-Remaining", remaining.toString());
      res.setHeader("X-RateLimit-Reset", ttlSeconds.toString());

      if (currentCount > maxRequests) {
        res.setHeader("Retry-After", ttlSeconds.toString());
        const errMessage =
          message || `Too many requests. Please try again in ${ttlSeconds} seconds.`;
        return next(new AppError(errMessage, 429, "RATE_LIMIT_EXCEEDED"));
      }

      next();
    } catch {
      // Fail open if an unexpected runtime error happens in limiter logic so traffic is not broken
      next();
    }
  };
}
