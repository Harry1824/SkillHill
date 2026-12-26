import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { User } from "./models/user.model.js";
import { SessionRepository } from "./repositories/session.repository.js";
import { RefreshToken } from "./models/refresh-token.model.js";
import bcrypt from "bcryptjs";

describe("Authentication & Security Controls — Full HTTP Integration Pipeline", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/auth/register", () => {
    it("should reject mutating request missing X-SkillHill-Client header (CSRF defense)", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .set("Origin", "http://localhost:3000")
        .send({
          email: "player1@example.com",
          password: "SecurePassword123!",
          username: "player1",
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    });

    it("should reject mutating request with untrusted origin", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .set("Origin", "http://evil-attacker.com")
        .set("X-SkillHill-Client", "1")
        .send({
          email: "player1@example.com",
          password: "SecurePassword123!",
          username: "player1",
        });

      expect(res.status).toBe(403);
    });

    it("should successfully register player with valid headers and sanitize response", async () => {
      const mockCreated = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        firstName: "Player",
        lastName: "One",
        username: "player1",
        email: "player1@example.com",
        role: "user",
        accountStatus: "active",
        isEmailVerified: false,
        kycStatus: "unsubmitted",
        createdAt: new Date(),
      };

      vi.spyOn(User, "create").mockResolvedValue(mockCreated as any);

      const res = await request(app)
        .post("/api/auth/register")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          email: "Player1@Example.com",
          password: "SecurePassword123!",
          firstName: "Player",
          lastName: "One",
          username: "player1",
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe("player1@example.com");
      expect(res.body.user.role).toBe("user");
      // Assert zero sensitive leak
      expect(res.body.user.password).toBeUndefined();
    });
  });

  describe("POST /api/auth/login", () => {
    it("should authenticate player, establish session family, and set isolated cookies", async () => {
      const hashedPassword = await bcrypt.hash("ValidPassword123!", 10);
      const mockUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        firstName: "Player",
        lastName: "One",
        username: "player1",
        email: "player1@example.com",
        password: hashedPassword,
        role: "player",
        accountStatus: "active",
        isEmailVerified: true,
        kycStatus: "unsubmitted",
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(mockUser),
          }),
        }),
      } as any);

      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(mockUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      const res = await request(app)
        .post("/api/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: "player1@example.com",
          password: "ValidPassword123!",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe("player1@example.com");

      // Verify Set-Cookie headers
      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      expect(setCookies.length).toBeGreaterThan(0);

      const userSessionCookie = setCookies.find((c: string) => c.startsWith("sh_user_session="));
      const userRefreshCookie = setCookies.find((c: string) => c.startsWith("sh_user_refresh="));

      expect(userSessionCookie).toBeDefined();
      expect(userSessionCookie).toContain("Path=/");
      expect(userSessionCookie).toContain("HttpOnly");

      expect(userRefreshCookie).toBeDefined();
      expect(userRefreshCookie).toContain("Path=/api/auth");
      expect(userRefreshCookie).toContain("HttpOnly");
    });
  });

  describe("POST /api/auth/refresh", () => {
    it("should atomically rotate refresh token within a transaction", async () => {
      const mockToken = {
        tokenHash: "hash123",
        familyId: "fam_rotate_123",
        consumedAt: null,
        expiresAt: new Date(Date.now() + 100000),
      };

      vi.spyOn(RefreshToken, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(mockToken),
        }),
      } as any);

      vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
        isValid: true,
        family: {
          familyId: "fam_rotate_123",
          userId: "65f1a2b3c4d5e6f7a8b9c0d1",
          context: "player",
        } as any,
      });

      vi.spyOn(SessionRepository.prototype, "rotateRefreshToken").mockResolvedValue({
        success: true,
        status: "rotated",
      });

      vi.spyOn(User, "findById").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue({
            _id: "65f1a2b3c4d5e6f7a8b9c0d1",
            username: "player1",
            role: "player",
            accountStatus: "active",
          }),
        }),
      } as any);

      const res = await request(app)
        .post("/api/auth/refresh")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .set("Cookie", ["sh_user_refresh=raw_refresh_token_string"])
        .send();

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      expect(setCookies.length).toBeGreaterThan(0);
      const newRefreshCookie = setCookies.find((c: string) => c.startsWith("sh_user_refresh="));
      expect(newRefreshCookie).toBeDefined();
    });
  });

  describe("POST /api/admin/auth/login", () => {
    it("should issue admin session and refresh cookies scoped to admin contexts", async () => {
      const hashedPassword = await bcrypt.hash("AdminSecret123!", 10);
      const mockAdmin = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d9",
        firstName: "Super",
        lastName: "Admin",
        username: "admin",
        email: "admin@skillhill.dev",
        password: hashedPassword,
        role: "admin",
        accountStatus: "active",
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(mockAdmin),
          }),
        }),
      } as any);

      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(mockAdmin as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      const res = await request(app)
        .post("/api/admin/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: "admin@skillhill.dev",
          password: "AdminSecret123!",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      const adminSessionCookie = setCookies.find((c: string) => c.startsWith("sh_admin_session="));
      const adminRefreshCookie = setCookies.find((c: string) => c.startsWith("sh_admin_refresh="));

      expect(adminSessionCookie).toBeDefined();
      expect(adminSessionCookie).toContain("Path=/");

      expect(adminRefreshCookie).toBeDefined();
      expect(adminRefreshCookie).toContain("Path=/api/admin/auth");
    });
  });
});
