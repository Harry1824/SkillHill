import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import express from "express";
import { rateLimiter } from "./rate-limiter.js";
import { errorHandler } from "./error-handler.js";
import * as redisModule from "../config/redis.js";

describe("Rate Limiter Middleware", () => {
  let app: express.Express;

  beforeEach(() => {
    vi.clearAllMocks();
    app = express();
    app.use(express.json());

    // Test route with rate limiting
    app.post(
      "/test-action",
      rateLimiter({
        windowSeconds: 60,
        maxRequests: 3,
        keyPrefix: "rl:test",
        message: "Action rate limit reached",
      }),
      (_req, res) => {
        res.json({ success: true });
      }
    );

    app.use(errorHandler);
  });

  it("should allow requests under the limit and set rate limit headers", async () => {
    vi.spyOn(redisModule, "incrementRateLimitInRedis").mockResolvedValue({
      count: 1,
      ttl: 59,
    });

    const res = await request(app)
      .post("/test-action")
      .set("x-test-rate-limit", "1");

    expect(res.status).toBe(200);
    expect(res.headers["x-ratelimit-limit"]).toBe("3");
    expect(res.headers["x-ratelimit-remaining"]).toBe("2");
    expect(res.headers["x-ratelimit-reset"]).toBe("59");
  });

  it("should return 429 Too Many Requests when limit is exceeded via Redis", async () => {
    vi.spyOn(redisModule, "incrementRateLimitInRedis").mockResolvedValue({
      count: 4,
      ttl: 45,
    });

    const res = await request(app)
      .post("/test-action")
      .set("x-test-rate-limit", "1");

    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBe("45");
    expect(res.headers["x-ratelimit-remaining"]).toBe("0");
    expect(res.body.error.message).toBe("Action rate limit reached");
  });

  it("should gracefully fall back to in-memory store when Redis returns null", async () => {
    // Redis unavailable
    vi.spyOn(redisModule, "incrementRateLimitInRedis").mockResolvedValue(null);

    // 1st request -> count: 1
    const res1 = await request(app).post("/test-action").set("x-test-rate-limit", "1");
    expect(res1.status).toBe(200);
    expect(res1.headers["x-ratelimit-remaining"]).toBe("2");

    // 2nd request -> count: 2
    const res2 = await request(app).post("/test-action").set("x-test-rate-limit", "1");
    expect(res2.status).toBe(200);
    expect(res2.headers["x-ratelimit-remaining"]).toBe("1");

    // 3rd request -> count: 3
    const res3 = await request(app).post("/test-action").set("x-test-rate-limit", "1");
    expect(res3.status).toBe(200);
    expect(res3.headers["x-ratelimit-remaining"]).toBe("0");

    // 4th request -> blocked!
    const res4 = await request(app).post("/test-action").set("x-test-rate-limit", "1");
    expect(res4.status).toBe(429);
    expect(res4.body.error.message).toBe("Action rate limit reached");
  });
});
