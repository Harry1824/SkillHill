import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  markFamilyRevokedInRedis,
  isFamilyRevokedInRedis,
  incrementRateLimitInRedis,
  isRedisConnected,
} from "./redis.js";

// Mock ioredis client
vi.mock("ioredis", () => {
  const store = new Map<string, string>();

  class MockRedis {
    status = "ready";
    on = vi.fn((event: string, cb: () => void) => {
      if (event === "ready" || event === "connect") {
        cb();
      }
    });

    async set(key: string, value: string, _mode?: string, _duration?: number): Promise<string> {
      store.set(key, value);
      return "OK";
    }

    async get(key: string): Promise<string | null> {
      return store.get(key) || null;
    }

    async exists(key: string): Promise<number> {
      return store.has(key) ? 1 : 0;
    }

    async del(key: string): Promise<number> {
      return store.delete(key) ? 1 : 0;
    }

    pipeline() {
      const commands: Array<() => Promise<[Error | null, unknown]>> = [];
      return {
        incr: (key: string) => {
          commands.push(async () => {
            const current = parseInt(store.get(key) || "0", 10) + 1;
            store.set(key, current.toString());
            return [null, current];
          });
          return this;
        },
        ttl: (key: string) => {
          commands.push(async () => {
            return [null, store.has(key) ? 60 : -1];
          });
          return this;
        },
        exec: async () => {
          const results = [];
          for (const cmd of commands) {
            results.push(await cmd());
          }
          return results;
        },
      };
    }

    async expire(_key: string, _ttl: number): Promise<number> {
      return 1;
    }

    async eval(
      _script: string,
      _numKeys: number,
      key: string,
      ttl: number | string
    ): Promise<[number, number]> {
      const current = parseInt(store.get(key) || "0", 10) + 1;
      store.set(key, current.toString());
      const windowSec = typeof ttl === "number" ? ttl : parseInt(ttl, 10);
      return [current, windowSec];
    }

    async quit(): Promise<string> {
      return "OK";
    }

    disconnect(): void {}
  }

  return { Redis: MockRedis };
});

describe("Redis Infrastructure & Negative Cache Interface", () => {
  const testFamilyId = "fam_test_uuid_12345";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should record revoked family in negative cache and return true on inspection", async () => {
    await markFamilyRevokedInRedis(testFamilyId, 900);

    const isRevoked = await isFamilyRevokedInRedis(testFamilyId);
    expect(isRevoked).toBe(true);
  });

  it("should return false when family is not in negative cache (NOT proof of validity)", async () => {
    const isRevoked = await isFamilyRevokedInRedis("fam_unrevoked_9999");
    expect(isRevoked).toBe(false);
  });

  it("should atomically increment rate limit counters", async () => {
    const res1 = await incrementRateLimitInRedis("test_ip_127_0_0_1", 60);
    expect(res1).not.toBeNull();
    expect(res1?.count).toBe(1);

    const res2 = await incrementRateLimitInRedis("test_ip_127_0_0_1", 60);
    expect(res2?.count).toBe(2);
  });
});
