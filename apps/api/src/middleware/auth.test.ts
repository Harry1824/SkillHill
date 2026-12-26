import { describe, it, expect, vi, beforeEach } from "vitest";
import { authenticatePlayer, authenticateAdmin, requireRole, requireUnrestrictedAccount } from "./auth.js";
import { generateAccessToken } from "../modules/auth/utils/token.utils.js";
import { SessionRepository } from "../modules/auth/repositories/session.repository.js";
import { User } from "../modules/auth/models/user.model.js";
import { UnauthorizedError, ForbiddenError, ServiceUnavailableError } from "./error-handler.js";

describe("Authentication & Authorization Middleware", () => {
  const next = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should reject player request when sh_user_session cookie is missing", async () => {
    const req: any = { cookies: {}, headers: {} };
    const res: any = {};

    await authenticatePlayer(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });

  it("should never fall back to sh_admin_session for player routes", async () => {
    const adminToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "adminuser",
      role: "admin",
      familyId: "fam_admin_123",
      context: "admin",
    });

    const req: any = {
      cookies: { sh_admin_session: adminToken }, // Only admin cookie present
      headers: {},
    };
    const res: any = {};

    await authenticatePlayer(req, res, next);
    // Must reject because player route strictly requires sh_user_session
    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });

  it("should authoritatively reject player request if session family is revoked in MongoDB", async () => {
    const playerToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "player1",
      role: "player",
      familyId: "fam_revoked_123",
      context: "player",
    });

    const req: any = {
      cookies: { sh_user_session: playerToken },
      headers: {},
    };
    const res: any = {};

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
      isValid: false,
      reason: "revoked_or_expired",
    });

    await authenticatePlayer(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });

  it("should fail closed with ServiceUnavailableError (503) if database cannot verify session family", async () => {
    const playerToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "player1",
      role: "player",
      familyId: "fam_outage_123",
      context: "player",
    });

    const req: any = {
      cookies: { sh_user_session: playerToken },
      headers: {},
    };
    const res: any = {};

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockRejectedValue(
      new Error("MongoNetworkTimeoutException")
    );

    await authenticatePlayer(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(ServiceUnavailableError));
  });

  it("should reject banned user even with a valid unexpired access token", async () => {
    const playerToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "banneduser",
      role: "player",
      familyId: "fam_banned_123",
      context: "player",
    });

    const req: any = {
      cookies: { sh_user_session: playerToken },
      headers: {},
    };
    const res: any = {};

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
      isValid: true,
      family: {
        familyId: "fam_banned_123",
        userId: "65f1a2b3c4d5e6f7a8b9c0d1",
        context: "player",
      } as any,
    });

    vi.spyOn(User, "findById").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({
          _id: "65f1a2b3c4d5e6f7a8b9c0d1",
          email: "banned@test.com",
          role: "player",
          accountStatus: "banned", // Banned account
        }),
      }),
    } as any);

    await authenticatePlayer(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
  });

  it("should authenticate active player and attach user and session family to req", async () => {
    const playerToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "validplayer",
      role: "player",
      familyId: "fam_valid_123",
      context: "player",
    });

    const req: any = {
      cookies: { sh_user_session: playerToken },
      headers: {},
    };
    const res: any = {};

    const mockFamily = {
      familyId: "fam_valid_123",
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      context: "player",
    };

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
      isValid: true,
      family: mockFamily as any,
    });

    vi.spyOn(User, "findById").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({
          _id: "65f1a2b3c4d5e6f7a8b9c0d1",
          email: "player@test.com",
          role: "player",
          accountStatus: "active",
          firstName: "Valid",
          lastName: "Player",
        }),
      }),
    } as any);

    await authenticatePlayer(req, res, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.user.id).toBe("65f1a2b3c4d5e6f7a8b9c0d1");
    expect(req.sessionFamily).toEqual(mockFamily);
  });

  it("should reject non-admin users in authenticateAdmin", async () => {
    const adminToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "fakeadmin",
      role: "player", // Token claims player role
      familyId: "fam_fake_admin",
      context: "admin",
    });

    const req: any = {
      cookies: { sh_admin_session: adminToken },
      headers: {},
    };
    const res: any = {};

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
      isValid: true,
      family: {
        familyId: "fam_fake_admin",
        userId: "65f1a2b3c4d5e6f7a8b9c0d1",
        context: "admin",
      } as any,
    });

    vi.spyOn(User, "findById").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({
          _id: "65f1a2b3c4d5e6f7a8b9c0d1",
          email: "player@test.com",
          role: "player", // DB confirms role is NOT admin
          accountStatus: "active",
        }),
      }),
    } as any);

    await authenticateAdmin(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
  });

  it("should enforce requireRole middleware", () => {
    const req: any = { user: { role: "player" } };
    const res: any = {};

    const adminGuard = requireRole("admin");
    adminGuard(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));

    const playerGuard = requireRole("player");
    playerGuard(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });

  it("should reject session if token subject does not match family userId (ownership mismatch)", async () => {
    const playerToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1", // Subject A
      username: "userA",
      role: "player",
      familyId: "fam_mismatch_123",
      context: "player",
    });

    const req: any = {
      cookies: { sh_user_session: playerToken },
      headers: {},
    };
    const res: any = {};

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
      isValid: true,
      family: {
        familyId: "fam_mismatch_123",
        userId: "65f1a2b3c4d5e6f7a8b9c0d9", // Family belongs to User B!
        context: "player",
      } as any,
    });

    await authenticatePlayer(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });

  it("should reject inactive accounts with ForbiddenError", async () => {
    const playerToken = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "inactiveUser",
      role: "player",
      familyId: "fam_inactive_123",
      context: "player",
    });

    const req: any = {
      cookies: { sh_user_session: playerToken },
      headers: {},
    };
    const res: any = {};

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
      isValid: true,
      family: {
        familyId: "fam_inactive_123",
        userId: "65f1a2b3c4d5e6f7a8b9c0d1",
        context: "player",
      } as any,
    });

    vi.spyOn(User, "findById").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({
          _id: "65f1a2b3c4d5e6f7a8b9c0d1",
          email: "inactive@test.com",
          role: "player",
          accountStatus: "inactive",
        }),
      }),
    } as any);

    await authenticatePlayer(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
  });

  it("should enforce requireUnrestrictedAccount on flagged accounts", () => {
    const flaggedReq: any = { user: { accountStatus: "flagged" } };
    const res: any = {};

    requireUnrestrictedAccount(flaggedReq, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));

    const activeReq: any = { user: { accountStatus: "active" } };
    requireUnrestrictedAccount(activeReq, res, next);
    expect(next).toHaveBeenCalledWith();
  });
});
