import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthService } from "./auth.service.js";
import { User } from "../models/user.model.js";
import { RefreshToken } from "../models/refresh-token.model.js";
import { SessionFamily } from "../models/session-family.model.js";
import { SessionRepository } from "../repositories/session.repository.js";
import {
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  NotFoundError,
} from "../../../middleware/error-handler.js";
import bcrypt from "bcryptjs";

describe("AuthService — Core Authentication & Single-Use Token Rotation", () => {
  let authService: AuthService;
  let mockSessionRepo: SessionRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSessionRepo = new SessionRepository();
    authService = new AuthService(mockSessionRepo);
  });

  describe("register", () => {
    it("should hash password, enforce least-privileged role, and return sanitized profile", async () => {
      const mockCreatedUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        firstName: "Alice",
        lastName: "Smith",
        username: "alicesmith",
        email: "alice@example.com",
        role: "user",
        accountStatus: "active",
        isEmailVerified: false,
        kycStatus: "unsubmitted",
        createdAt: new Date(),
      };

      vi.spyOn(User, "create").mockResolvedValue(mockCreatedUser as any);

      const result = await authService.register({
        email: "Alice@Example.COM",
        password: "SuperSecurePassword123!",
        firstName: "Alice",
        lastName: "Smith",
        username: "alicesmith",
      });

      expect(User.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "alice@example.com", // Normalized
          role: "user", // Least privileged role
          accountStatus: "active",
        })
      );

      // Verify sanitized DTO
      expect(result.id).toBe("65f1a2b3c4d5e6f7a8b9c0d1");
      expect(result.email).toBe("alice@example.com");
      expect((result as any).password).toBeUndefined();
    });

    it("should safely handle duplicate registration without leaking internal account state", async () => {
      const mongoDuplicateError: any = new Error("E11000 duplicate key error");
      mongoDuplicateError.code = 11000;

      vi.spyOn(User, "create").mockRejectedValue(mongoDuplicateError);

      await expect(
        authService.register({
          email: "duplicate@example.com",
          password: "password123",
          username: "duplicate",
        })
      ).rejects.toThrow(ConflictError);
    });
  });

  describe("login", () => {
    it("should validate credentials, establish SessionFamily, and return tokens", async () => {
      const hashedPassword = await bcrypt.hash("correctPassword123", 10);
      const mockUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        email: "player@example.com",
        password: hashedPassword,
        role: "player",
        accountStatus: "active",
        firstName: "Bob",
        lastName: "Jones",
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(mockUser),
          }),
        }),
      } as any);

      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(mockUser as any);
      vi.spyOn(mockSessionRepo, "createInitialSession").mockResolvedValue({} as any);

      const result = await authService.login({
        login: "player@example.com",
        password: "correctPassword123",
      });

      expect(result.user.email).toBe("player@example.com");
      expect(result.accessToken).toBeDefined();
      expect(result.rawRefreshToken).toHaveLength(64);
      expect(result.familyId).toBeDefined();
      expect(mockSessionRepo.createInitialSession).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: mockUser._id,
          context: "player",
        })
      );
    });

    it("should reject with generic UnauthorizedError on invalid password", async () => {
      const hashedPassword = await bcrypt.hash("correctPassword123", 10);
      const mockUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        email: "player@example.com",
        password: hashedPassword,
        role: "player",
        accountStatus: "active",
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(mockUser),
          }),
        }),
      } as any);

      await expect(
        authService.login({
          login: "player@example.com",
          password: "wrongPassword",
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it("should reject login for banned user with ForbiddenError", async () => {
      const hashedPassword = await bcrypt.hash("correctPassword123", 10);
      const mockUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        email: "banned@example.com",
        password: hashedPassword,
        accountStatus: "banned",
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(mockUser),
          }),
        }),
      } as any);

      await expect(
        authService.login({
          login: "banned@example.com",
          password: "correctPassword123",
        })
      ).rejects.toThrow(ForbiddenError);
    });

    it("should reject admin login attempt by non-admin user", async () => {
      const hashedPassword = await bcrypt.hash("adminPass123", 10);
      const mockUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        email: "player@example.com",
        password: hashedPassword,
        role: "player", // Non-admin role
        accountStatus: "active",
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(mockUser),
          }),
        }),
      } as any);

      await expect(
        authService.login(
          { login: "player@example.com", password: "adminPass123" },
          "admin"
        )
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe("refreshSession & Replay Detection", () => {
    it("should rotate refresh token and issue new access token upon presenting valid token", async () => {
      const mockTokenRecord = {
        tokenHash: "hash_of_token",
        familyId: "fam_active_123",
        consumedAt: null,
        expiresAt: new Date(Date.now() + 100000),
      };

      vi.spyOn(RefreshToken, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(mockTokenRecord),
        }),
      } as any);

      vi.spyOn(mockSessionRepo, "verifySessionFamily").mockResolvedValue({
        isValid: true,
        family: {
          familyId: "fam_active_123",
          userId: "65f1a2b3c4d5e6f7a8b9c0d1",
          context: "player",
        } as any,
      });

      vi.spyOn(mockSessionRepo, "rotateRefreshToken").mockResolvedValue({
        success: true,
        status: "rotated",
      });

      vi.spyOn(User, "findById").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue({
            _id: "65f1a2b3c4d5e6f7a8b9c0d1",
            username: "activeplayer",
            role: "player",
            accountStatus: "active",
          }),
        }),
      } as any);

      const result = await authService.refreshSession(
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "player"
      );

      expect(result.accessToken).toBeDefined();
      expect(result.rawRefreshToken).toHaveLength(64);
      expect(mockSessionRepo.rotateRefreshToken).toHaveBeenCalled();
    });

    it("should detect replay of already consumed token and immediately revoke session family", async () => {
      const consumedTokenRecord = {
        tokenHash: "consumed_hash",
        familyId: "fam_compromised_456",
        consumedAt: new Date(Date.now() - 5000), // Already consumed!
        expiresAt: new Date(Date.now() + 100000),
      };

      vi.spyOn(RefreshToken, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(consumedTokenRecord),
        }),
      } as any);

      vi.spyOn(mockSessionRepo, "revokeSessionFamily").mockResolvedValue(true);

      await expect(
        authService.refreshSession("replayed_token_string", "player")
      ).rejects.toThrow(UnauthorizedError);

      // Invariant: Session family must be revoked immediately with reason reuse_detected
      expect(mockSessionRepo.revokeSessionFamily).toHaveBeenCalledWith(
        "fam_compromised_456",
        "reuse_detected"
      );
    });
  });

  describe("logout & admin session revocation", () => {
    it("should revoke session family on logout", async () => {
      vi.spyOn(mockSessionRepo, "revokeSessionFamily").mockResolvedValue(true);

      const result = await authService.logout("fam_logout_123");
      expect(result).toBe(true);
      expect(mockSessionRepo.revokeSessionFamily).toHaveBeenCalledWith(
        "fam_logout_123",
        "logout"
      );
    });

    it("should administratively revoke session family when it exists in MongoDB", async () => {
      vi.spyOn(SessionFamily, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue({
            familyId: "fam_target_456",
            revokedAt: null,
          }),
        }),
      } as any);
      vi.spyOn(mockSessionRepo, "revokeSessionFamily").mockResolvedValue(true);

      const result = await authService.adminRevokeSession("fam_target_456");
      expect(result).toBe(true);
      expect(mockSessionRepo.revokeSessionFamily).toHaveBeenCalledWith(
        "fam_target_456",
        "admin_revocation"
      );
    });

    it("should throw NotFoundError if admin tries to revoke non-existent session family", async () => {
      vi.spyOn(SessionFamily, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(null),
        }),
      } as any);

      await expect(
        authService.adminRevokeSession("fam_missing_999")
      ).rejects.toThrow(NotFoundError);
    });
  });
});
