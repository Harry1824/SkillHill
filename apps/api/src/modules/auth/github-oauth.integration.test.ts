import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { User } from "./models/user.model.js";
import { UserRewardBalance } from "../typing-rewards/models/user-reward-balance.model.js";
import { SessionRepository } from "./repositories/session.repository.js";
import { OAuthService } from "./services/oauth.service.js";
import * as redisModule from "../../config/redis.js";
import * as envModule from "../../config/env.js";

describe("GitHub OAuth Integration & Security Pipeline", () => {
  const app = createApp();

  const validState = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
  const validCookiePayload = JSON.stringify({
    state: validState,
    from: "/contests/arena-99",
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/auth/oauth/github — Initiation Route", () => {
    it("should reject initiation with clean error if GITHUB_CLIENT_ID is not configured", async () => {
      vi.spyOn(envModule, "getEnv").mockReturnValue({
        ...envModule.getEnv(),
        GITHUB_CLIENT_ID: undefined,
      });

      // API request returns 400 BadRequest
      const res = await request(app)
        .get("/api/auth/oauth/github?redirect=false")
        .set("X-SkillHill-Client", "1");
      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("GitHub OAuth is not configured on this server");

      // Browser navigation redirects to login page with friendly error parameter
      const browserRes = await request(app).get("/api/auth/oauth/github");
      expect(browserRes.status).toBe(302);
      expect(browserRes.headers.location).toContain("/login?error=");
    });

    it("should issue state parameter, set HttpOnly cookie, and generate valid GitHub authorization URL", async () => {
      vi.spyOn(envModule, "getEnv").mockReturnValue({
        ...envModule.getEnv(),
        GITHUB_CLIENT_ID: "github-test-client-id",
        GITHUB_CLIENT_SECRET: "github-test-secret",
        GITHUB_REDIRECT_URI: "http://localhost:5000/api/auth/oauth/github/callback",
      });

      const res = await request(app).get("/api/auth/oauth/github");

      expect(res.status).toBe(302);
      expect(res.headers.location).toBeDefined();

      const locationUrl = new URL(res.headers.location);
      expect(locationUrl.origin).toBe("https://github.com");
      expect(locationUrl.pathname).toBe("/login/oauth/authorize");
      expect(locationUrl.searchParams.get("client_id")).toBe("github-test-client-id");
      expect(locationUrl.searchParams.get("redirect_uri")).toBe("http://localhost:5000/api/auth/oauth/github/callback");
      expect(locationUrl.searchParams.get("scope")).toBe("read:user user:email");

      const state = locationUrl.searchParams.get("state");
      expect(state).toHaveLength(64);

      // Verify transient OAuth cookie
      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      const oauthCookie = setCookies.find((c: string) => c.startsWith("sh_oauth_github="));
      expect(oauthCookie).toBeDefined();
      expect(oauthCookie).toContain("Path=/api/auth/oauth/github");
      expect(oauthCookie).toContain("HttpOnly");
    });
  });

  describe("GET /api/auth/oauth/github/callback — Callback Route & Error Handling", () => {
    it("should handle user cancellation or provider error gracefully", async () => {
      const res = await request(app)
        .get("/api/auth/oauth/github/callback?error=access_denied&error_description=The+user+has+denied+your+application")
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("GitHub OAuth error: The user has denied your application");
    });

    it("should reject callback when authorization code is missing", async () => {
      const res = await request(app)
        .get("/api/auth/oauth/github/callback?state=some_state")
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Missing authorization code from GitHub");
    });

    it("should reject callback when state does not match cookie or has expired/replayed", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(false);

      const res = await request(app)
        .get(`/api/auth/oauth/github/callback?code=mock_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_github=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Invalid, expired, or replayed OAuth state");
    });

    it("should successfully authenticate new GitHub user, persist githubAvatarUrl, and issue session", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const mockGitHubProfile = {
        provider: "github" as const,
        providerId: "98765432",
        email: "octocat@github.com",
        isEmailVerified: true,
        firstName: "Octo",
        lastName: "Cat",
        avatarUrl: "https://avatars.githubusercontent.com/u/98765432?v=4",
      };

      vi.spyOn(OAuthService.prototype, "exchangeGitHubCode").mockResolvedValue(mockGitHubProfile);

      // No existing user found by ID or email
      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
      } as any);

      const mockCreatedUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        firstName: "Octo",
        lastName: "Cat",
        username: "octocat",
        email: "octocat@github.com",
        role: "user",
        accountStatus: "active",
        authProvider: "github",
        githubId: "98765432",
        githubAvatarUrl: "https://avatars.githubusercontent.com/u/98765432?v=4",
        avatarUrl: "https://avatars.githubusercontent.com/u/98765432?v=4",
        isEmailVerified: true,
        isPhoneVerified: false,
        kycStatus: "unsubmitted",
        competitiveRating: 1200,
        highestRating: 1200,
        division: "Intermediate",
        ratedContestCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.spyOn(User, "create").mockResolvedValue(mockCreatedUser as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(mockCreatedUser as any);
      vi.spyOn(UserRewardBalance, "findOneAndUpdate").mockReturnValue({
        exec: vi.fn().mockResolvedValue({}),
      } as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      const res = await request(app)
        .get(`/api/auth/oauth/github/callback?code=valid_github_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_github=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe("octocat@github.com");
      expect(res.body.user.avatarUrl).toBe("https://avatars.githubusercontent.com/u/98765432?v=4");
      expect(res.body.user.githubAvatarUrl).toBe("https://avatars.githubusercontent.com/u/98765432?v=4");

      // Verify auth session cookie is issued
      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      const sessionCookie = setCookies.find((c: string) => c.startsWith("sh_user_session="));
      expect(sessionCookie).toBeDefined();
    });

    it("should safely link existing verified user by email, set githubAvatarUrl, and preserve existing custom avatar", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingUserWithCustomAvatar = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d2",
        firstName: "Jane",
        lastName: "Doe",
        username: "janedoe",
        email: "jane@example.com",
        isEmailVerified: true,
        customAvatarUrl: "https://storage.skillhill.dev/avatars/custom-jane.webp",
        avatarUrl: "https://storage.skillhill.dev/avatars/custom-jane.webp",
      };

      // 1st lookup by githubId -> null; 2nd lookup by email -> existingUserWithCustomAvatar
      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(existingUserWithCustomAvatar) }),
        } as any);

      const updatedUserDoc = {
        ...existingUserWithCustomAvatar,
        githubId: "github-jane-id",
        githubAvatarUrl: "https://avatars.githubusercontent.com/u/12345?v=4",
        // Notice avatarUrl still points to custom avatar!
        avatarUrl: "https://storage.skillhill.dev/avatars/custom-jane.webp",
      };

      const findByIdAndUpdateSpy = vi.spyOn(User, "findByIdAndUpdate").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(updatedUserDoc) }),
      } as any);

      vi.spyOn(OAuthService.prototype, "exchangeGitHubCode").mockResolvedValue({
        provider: "github",
        providerId: "github-jane-id",
        email: "jane@example.com",
        isEmailVerified: true,
        firstName: "Jane",
        lastName: "Doe",
        avatarUrl: "https://avatars.githubusercontent.com/u/12345?v=4",
      });

      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      const res = await request(app)
        .get(`/api/auth/oauth/github/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_github=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      // Effective avatar must remain custom avatar!
      expect(res.body.user.avatarUrl).toBe("https://storage.skillhill.dev/avatars/custom-jane.webp");
      expect(res.body.user.customAvatarUrl).toBe("https://storage.skillhill.dev/avatars/custom-jane.webp");
      expect(res.body.user.githubAvatarUrl).toBe("https://avatars.githubusercontent.com/u/12345?v=4");

      // Verify update did not overwrite custom avatarUrl
      expect(findByIdAndUpdateSpy).toHaveBeenCalledWith(
        "65f1a2b3c4d5e6f7a8b9c0d2",
        {
          $set: {
            githubId: "github-jane-id",
            githubAvatarUrl: "https://avatars.githubusercontent.com/u/12345?v=4",
          },
        },
        { new: true }
      );
    });

    it("should REJECT linking to unverified local account to prevent pre-account hijacking", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const unverifiedUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d3",
        email: "victim@example.com",
        isEmailVerified: false,
      };

      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(unverifiedUser) }),
        } as any);

      vi.spyOn(OAuthService.prototype, "exchangeGitHubCode").mockResolvedValue({
        provider: "github",
        providerId: "github-hijack-attempt",
        email: "victim@example.com",
        isEmailVerified: true,
        firstName: "GitHub",
        lastName: "User",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/github/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_github=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(409);
      expect(res.body.error.message).toContain("An unverified local account exists with this email address");
    });
  });
});
