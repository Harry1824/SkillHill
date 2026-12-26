import { describe, it, expect, vi, beforeEach } from "vitest";
import { SessionRepository } from "./session.repository.js";
import { SessionFamily } from "../models/session-family.model.js";
import * as redisModule from "../../../config/redis.js";

vi.mock("../../../config/redis.js", () => ({
  isFamilyRevokedInRedis: vi.fn(),
  markFamilyRevokedInRedis: vi.fn(),
}));

describe("SessionRepository — Session Family Invariants & Authoritative Verification", () => {
  let repository: SessionRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new SessionRepository();
  });

  it("should immediately reject if session family is present in Redis negative cache", async () => {
    vi.mocked(redisModule.isFamilyRevokedInRedis).mockResolvedValue(true);

    const result = await repository.verifySessionFamily("fam_revoked_123");

    expect(result.isValid).toBe(false);
    expect(result.reason).toBe("revoked_in_cache");
  });

  it("should query MongoDB primary when not in negative cache and reject if revoked", async () => {
    vi.mocked(redisModule.isFamilyRevokedInRedis).mockResolvedValue(false);

    // Mock MongoDB SessionFamily.findOne query
    const mockFindOne = vi.spyOn(SessionFamily, "findOne").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      }),
    } as any);

    const result = await repository.verifySessionFamily("fam_revoked_in_db");

    expect(result.isValid).toBe(false);
    expect(result.reason).toBe("revoked_or_expired");
    expect(mockFindOne).toHaveBeenCalled();
  });

  it("should enforce player vs admin session context isolation", async () => {
    vi.mocked(redisModule.isFamilyRevokedInRedis).mockResolvedValue(false);

    vi.spyOn(SessionFamily, "findOne").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({
          familyId: "fam_admin_123",
          userId: "65f1a2b3c4d5e6f7a8b9c0d1",
          context: "admin", // Admin session
          revokedAt: null,
          expiresAt: new Date(Date.now() + 10000),
        }),
      }),
    } as any);

    // Attempt to verify with expectedContext = "player"
    const result = await repository.verifySessionFamily("fam_admin_123", "player");

    expect(result.isValid).toBe(false);
    expect(result.reason).toBe("context_mismatch");
  });

  it("should authoritatively confirm validity when SessionFamily is active and context matches", async () => {
    vi.mocked(redisModule.isFamilyRevokedInRedis).mockResolvedValue(false);

    const activeFamily = {
      familyId: "fam_player_active",
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      context: "player",
      revokedAt: null,
      expiresAt: new Date(Date.now() + 100000),
    };

    vi.spyOn(SessionFamily, "findOne").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(activeFamily),
      }),
    } as any);

    const result = await repository.verifySessionFamily("fam_player_active", "player");

    expect(result.isValid).toBe(true);
    expect(result.family?.familyId).toBe("fam_player_active");
  });
});
