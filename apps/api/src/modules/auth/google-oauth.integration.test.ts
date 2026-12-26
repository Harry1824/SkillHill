import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { User } from "./models/user.model.js";
import { UserRewardBalance } from "../typing-rewards/models/user-reward-balance.model.js";
import { SessionRepository } from "./repositories/session.repository.js";
import { OAuthService } from "./services/oauth.service.js";
import * as redisModule from "../../config/redis.js";

describe("Google OAuth 2.0 Integration & Security Pipeline", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/auth/oauth/google — Initiation Route", () => {
    it("should issue PKCE & state parameters, set HttpOnly cookie, and redirect to Google accounts", async () => {
      const res = await request(app).get("/api/auth/oauth/google");

      expect(res.status).toBe(302);
      expect(res.headers.location).toBeDefined();

      const locationUrl = new URL(res.headers.location);
      expect(locationUrl.origin).toBe("https://accounts.google.com");
      expect(locationUrl.pathname).toBe("/o/oauth2/v2/auth");
      expect(locationUrl.searchParams.get("response_type")).toBe("code");
      expect(locationUrl.searchParams.get("scope")).toBe("openid email profile");
      expect(locationUrl.searchParams.get("code_challenge_method")).toBe("S256");

      const state = locationUrl.searchParams.get("state");
      expect(state).toHaveLength(64);

      // Verify transient OAuth cookie
      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      const oauthCookie = setCookies.find((c: string) => c.startsWith("sh_oauth_google="));
      expect(oauthCookie).toBeDefined();
      expect(oauthCookie).toContain("Path=/api/auth/oauth/google");
      expect(oauthCookie).toContain("HttpOnly");

      // Verify cookie contents contain matching state and codeVerifier
      const rawCookieVal = decodeURIComponent(oauthCookie!.split(";")[0].replace("sh_oauth_google=", ""));
      const parsed = JSON.parse(rawCookieVal);
      expect(parsed.state).toBe(state);
      expect(parsed.codeVerifier).toBeDefined();
    });

    it("should return JSON containing authorization URL when redirect=false", async () => {
      const res = await request(app).get("/api/auth/oauth/google?redirect=false");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.url).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    });
  });

  describe("GET /api/auth/oauth/google/callback — Provider Error Handling", () => {
    it("should handle user consent cancellation (?error=access_denied) and clear cookie", async () => {
      const res = await request(app)
        .get("/api/auth/oauth/google/callback?error=access_denied&error_description=User+declined+permission")
        .set("Accept", "text/html");

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain("/login?error=User%20declined%20permission");

      // Cookie is cleared
      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      const clearedCookie = setCookies.find((c: string) => c.startsWith("sh_oauth_google="));
      expect(clearedCookie).toBeDefined();
      expect(clearedCookie).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    });

    it("should return 400 BadRequest when provider error occurs during API invocation", async () => {
      const res = await request(app)
        .get("/api/auth/oauth/google/callback?error=invalid_request")
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Google OAuth error: invalid_request");
    });

    it("should reject callback when authorization code is missing", async () => {
      const res = await request(app)
        .get("/api/auth/oauth/google/callback")
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Missing authorization code");
    });
  });

  describe("GET /api/auth/oauth/google/callback — State & Replay Validation", () => {
    it("should reject callback when incoming state does not match saved state cookie", async () => {
      const savedState = "a".repeat(64);
      const forgedState = "b".repeat(64);
      const cookiePayload = JSON.stringify({ state: savedState, codeVerifier: "verifier123" });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=mock_code&state=${forgedState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(cookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Invalid, expired, or replayed OAuth state");
    });

    it("should reject callback when state cookie is missing", async () => {
      const state = "a".repeat(64);

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=mock_code&state=${state}`)
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Invalid, expired, or replayed OAuth state");
    });

    it("should reject callback replay when state was already consumed in Redis", async () => {
      const state = "c".repeat(64);
      const cookiePayload = JSON.stringify({ state, codeVerifier: "verifier123" });

      // Simulate state already consumed in Redis
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(false);

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=mock_code&state=${state}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(cookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Invalid, expired, or replayed OAuth state");
    });
  });

  describe("GET /api/auth/oauth/google/callback — Account Creation & Safe Linking", () => {
    const validState = "d".repeat(64);
    const validCookiePayload = JSON.stringify({ state: validState, codeVerifier: "verifier123" });

    it("should create fresh user account, issue player session cookies, and redirect to dashboard", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      // No user by googleId or email
      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(null),
        }),
      } as any);

      const createdUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        firstName: "New",
        lastName: "Player",
        email: "newplayer@example.com",
        username: "New_Player",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-sub-12345",
        isEmailVerified: true,
        kycStatus: "unsubmitted",
        createdAt: new Date(),
      };

      vi.spyOn(User, "create").mockResolvedValue(createdUser as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(createdUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      // Mock exchangeGoogleCode
      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-sub-12345",
        email: "newplayer@example.com",
        isEmailVerified: true,
        firstName: "New",
        lastName: "Player",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("Accept", "text/html");

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain("/dashboard");

      // Verify Set-Cookie headers for session establishment
      const setCookies = (res.headers["set-cookie"] as unknown as string[]) || [];
      const userSessionCookie = setCookies.find((c: string) => c.startsWith("sh_user_session="));
      const userRefreshCookie = setCookies.find((c: string) => c.startsWith("sh_user_refresh="));
      const clearedOauthCookie = setCookies.find((c: string) => c.startsWith("sh_oauth_google="));

      expect(userSessionCookie).toBeDefined();
      expect(userSessionCookie).toContain("Path=/");
      expect(userSessionCookie).toContain("HttpOnly");

      expect(userRefreshCookie).toBeDefined();
      expect(userRefreshCookie).toContain("Path=/api/auth");
      expect(userRefreshCookie).toContain("HttpOnly");

      expect(clearedOauthCookie).toBeDefined();
      expect(clearedOauthCookie).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    });

    it("should safely link Google identity to existing local account when email is verified", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingVerifiedUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d2",
        firstName: "Verified",
        lastName: "User",
        email: "verified@example.com",
        role: "user",
        accountStatus: "active",
        isEmailVerified: true,
      };

      // 1st findOne (by googleId) -> null
      // 2nd findOne (by email) -> existingVerifiedUser
      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(existingVerifiedUser) }),
        } as any);

      vi.spyOn(User, "findByIdAndUpdate")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue({ ...existingVerifiedUser, googleId: "google-linked-id" }),
          }),
        } as any)
        .mockResolvedValueOnce({} as any);

      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-linked-id",
        email: "verified@example.com",
        isEmailVerified: true,
        firstName: "Verified",
        lastName: "User",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe("verified@example.com");
    });

    it("should REJECT linking and protect against pre-account hijacking when target local account is unverified", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingUnverifiedUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d3",
        email: "target@example.com",
        isEmailVerified: false, // Unverified local account!
      };

      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(existingUnverifiedUser) }),
        } as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-attacker-attempt",
        email: "target@example.com",
        isEmailVerified: true,
        firstName: "Google",
        lastName: "User",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(409);
      expect(res.body.error.message).toContain("An unverified local account exists with this email address");
    });

    it("should preserve and redirect to requested safe ?from player destination", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d9",
        firstName: "Contest",
        lastName: "Player",
        email: "contestant@example.com",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-contest-player",
        isEmailVerified: true,
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(existingUser) }),
      } as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(existingUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-contest-player",
        email: "contestant@example.com",
        isEmailVerified: true,
        firstName: "Contest",
        lastName: "Player",
      });

      const customFromPayload = JSON.stringify({
        state: validState,
        codeVerifier: "verifier123",
        from: "/contests/weekly-1",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(customFromPayload)}`])
        .set("Accept", "text/html");

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe("http://localhost:3000/contests/weekly-1");
    });

    it("should sanitize malicious protocol-relative or admin destination to /dashboard", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d9",
        firstName: "Player",
        lastName: "Safe",
        email: "safe@example.com",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-safe-player",
        isEmailVerified: true,
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(existingUser) }),
      } as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(existingUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-safe-player",
        email: "safe@example.com",
        isEmailVerified: true,
        firstName: "Player",
        lastName: "Safe",
      });

      // Test 1: protocol-relative open redirect //evil.com
      const evilPayload = JSON.stringify({
        state: validState,
        codeVerifier: "verifier123",
        from: "//evil.com/phish",
      });

      const evilRes = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(evilPayload)}`])
        .set("Accept", "text/html");

      expect(evilRes.status).toBe(302);
      expect(evilRes.headers.location).toBe("http://localhost:3000/dashboard");

      // Test 2: player attempting to land on admin portal
      const adminPayload = JSON.stringify({
        state: validState,
        codeVerifier: "verifier123",
        from: "/admin/contests",
      });

      const adminRes = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(adminPayload)}`])
        .set("Accept", "text/html");

      expect(adminRes.status).toBe(302);
      expect(adminRes.headers.location).toBe("http://localhost:3000/dashboard");
    });

    it("should handle concurrent callback race condition by recovering from duplicate key error", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const createdUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d8",
        firstName: "Racer",
        lastName: "Google",
        email: "racer@example.com",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-racer-id",
        isEmailVerified: true,
      };

      // 1. First findOne by googleId -> null
      // 2. Second findOne by email -> null
      // 3. User.create throws E11000 duplicate key error (race condition)
      // 4. Reload findOne finds the concurrently created user!
      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(createdUser) }),
        } as any);

      const duplicateError: any = new Error("E11000 duplicate key error collection");
      duplicateError.code = 11000;
      vi.spyOn(User, "create").mockRejectedValue(duplicateError);

      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(createdUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-racer-id",
        email: "racer@example.com",
        isEmailVerified: true,
        firstName: "Racer",
        lastName: "Google",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("Accept", "text/html");

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain("/dashboard");
    });

    it("first-time Google login provisions exactly one user with linked player profile and reward balance", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(null),
        }),
      } as any);

      const createdUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0e1",
        firstName: "Einherjar",
        lastName: "User",
        email: "einherjar@example.com",
        username: "Einherjar_User",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-einherjar-id",
        isEmailVerified: true,
        competitiveRating: 1200,
        highestRating: 1200,
        division: "Intermediate",
        ratedContestCount: 0,
        createdAt: new Date(),
      };

      const createSpy = vi.spyOn(User, "create").mockResolvedValue(createdUser as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(createdUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);
      const balanceSpy = vi.spyOn(UserRewardBalance, "findOneAndUpdate").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-einherjar-id",
        email: "einherjar@example.com",
        isEmailVerified: true,
        firstName: "Einherjar",
        lastName: "User",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.username).toBe("Einherjar_User");
      expect(res.body.user.competitiveRating).toBe(1200);
      expect(res.body.user.division).toBe("Intermediate");

      // Verify User.create was called with valid username and rating identity
      expect(createSpy).toHaveBeenCalledTimes(1);
      const userCreateArgs = createSpy.mock.calls[0][0] as any;
      expect(userCreateArgs.username).toBe("Einherjar_User");
      expect(userCreateArgs.competitiveRating).toBe(1200);

      // Verify UserRewardBalance was initialized atomically
      expect(balanceSpy).toHaveBeenCalledTimes(1);
    });

    it("repeated Google login reuses existing account without creating a duplicate user", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0e2",
        firstName: "Einherjar",
        lastName: "User",
        email: "einherjar@example.com",
        username: "Einherjar_User",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-existing-id",
        isEmailVerified: true,
        competitiveRating: 1450,
        highestRating: 1520,
        division: "Advanced",
        ratedContestCount: 12,
      };

      // Existing user found by googleId on primary
      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(existingUser),
        }),
      } as any);

      const createSpy = vi.spyOn(User, "create");
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(existingUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);
      vi.spyOn(UserRewardBalance, "findOneAndUpdate").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-existing-id",
        email: "einherjar@example.com",
        isEmailVerified: true,
        firstName: "Einherjar",
        lastName: "User",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.id).toBe("65f1a2b3c4d5e6f7a8b9c0e2");
      expect(res.body.user.username).toBe("Einherjar_User");

      // Verify NO new user was created
      expect(createSpy).not.toHaveBeenCalled();
    });

    it("preserves existing account rating, contest count, and custom username on repeat login", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingPlayer = {
        _id: "65f1a2b3c4d5e6f7a8b9c0e3",
        firstName: "Einherjar",
        lastName: "User",
        email: "einherjar@example.com",
        username: "custom_champion_handle",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-champ-id",
        isEmailVerified: true,
        competitiveRating: 1850,
        highestRating: 1920,
        division: "Expert",
        ratedContestCount: 25,
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(existingPlayer),
        }),
      } as any);

      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(existingPlayer as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);
      vi.spyOn(UserRewardBalance, "findOneAndUpdate").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-champ-id",
        email: "einherjar@example.com",
        isEmailVerified: true,
        firstName: "Einherjar",
        lastName: "User",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.user.username).toBe("custom_champion_handle");
      expect(res.body.user.competitiveRating).toBe(1850);
      expect(res.body.user.highestRating).toBe(1920);
      expect(res.body.user.division).toBe("Expert");
      expect(res.body.user.ratedContestCount).toBe(25);
    });
  });

  describe("Google Profile Photo Synchronization & Precedence", () => {
    const validState = "d".repeat(64);
    const validCookiePayload = JSON.stringify({ state: validState, codeVerifier: "verifier123" });

    it("should persist Google picture claim on fresh registration and return it in user DTO", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
      } as any);

      const createdUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0e1",
        firstName: "Google",
        lastName: "Coder",
        username: "google_coder",
        email: "coder@gmail.com",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-photo-test-id",
        googleAvatarUrl: "https://lh3.googleusercontent.com/a/ACg8ocL_photo1",
        avatarUrl: "https://lh3.googleusercontent.com/a/ACg8ocL_photo1",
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

      vi.spyOn(User, "create").mockResolvedValue(createdUser as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(createdUser as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-photo-test-id",
        email: "coder@gmail.com",
        isEmailVerified: true,
        firstName: "Google",
        lastName: "Coder",
        avatarUrl: "https://lh3.googleusercontent.com/a/ACg8ocL_photo1",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.user.avatarUrl).toBe("https://lh3.googleusercontent.com/a/ACg8ocL_photo1");
      expect(res.body.user.googleAvatarUrl).toBe("https://lh3.googleusercontent.com/a/ACg8ocL_photo1");
    });

    it("should handle missing Google photo gracefully without crashing or invalid URL", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
      } as any);

      const createdUserNoPhoto = {
        _id: "65f1a2b3c4d5e6f7a8b9c0e2",
        firstName: "NoPhoto",
        lastName: "User",
        username: "nophoto_user",
        email: "nophoto@gmail.com",
        role: "user",
        accountStatus: "active",
        authProvider: "google",
        googleId: "google-no-photo-id",
        googleAvatarUrl: undefined,
        avatarUrl: undefined,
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

      vi.spyOn(User, "create").mockResolvedValue(createdUserNoPhoto as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue(createdUserNoPhoto as any);
      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-no-photo-id",
        email: "nophoto@gmail.com",
        isEmailVerified: true,
        firstName: "NoPhoto",
        lastName: "User",
        avatarUrl: undefined, // Missing photo claim
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.user.avatarUrl).toBeUndefined();
    });

    it("should NOT overwrite a user's custom avatar when they subsequently sign in with Google", async () => {
      vi.spyOn(redisModule, "consumeOAuthStateInRedis").mockResolvedValue(true);

      const existingUserWithCustom = {
        _id: "65f1a2b3c4d5e6f7a8b9c0e3",
        firstName: "Custom",
        lastName: "Hero",
        username: "custom_hero",
        email: "hero@gmail.com",
        role: "user",
        accountStatus: "active",
        googleId: "google-hero-id",
        googleAvatarUrl: "https://lh3.googleusercontent.com/old-google.jpg",
        customAvatarUrl: "https://storage.skillhill.dev/avatars/user-chosen-avatar.webp",
        avatarUrl: "https://storage.skillhill.dev/avatars/user-chosen-avatar.webp",
      };

      const updatedUserDoc = {
        ...existingUserWithCustom,
        googleAvatarUrl: "https://lh3.googleusercontent.com/new-google.jpg",
        // avatarUrl remains pointing to custom avatar!
        avatarUrl: "https://storage.skillhill.dev/avatars/user-chosen-avatar.webp",
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(existingUserWithCustom) }),
      } as any);

      const findByIdAndUpdateSpy = vi.spyOn(User, "findByIdAndUpdate").mockReturnValue({
        read: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(updatedUserDoc) }),
      } as any);

      vi.spyOn(SessionRepository.prototype, "createInitialSession").mockResolvedValue({} as any);

      vi.spyOn(OAuthService.prototype, "exchangeGoogleCode").mockResolvedValue({
        provider: "google",
        providerId: "google-hero-id",
        email: "hero@gmail.com",
        isEmailVerified: true,
        firstName: "Custom",
        lastName: "Hero",
        avatarUrl: "https://lh3.googleusercontent.com/new-google.jpg",
      });

      const res = await request(app)
        .get(`/api/auth/oauth/google/callback?code=valid_code&state=${validState}`)
        .set("Cookie", [`sh_oauth_google=${encodeURIComponent(validCookiePayload)}`])
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      // Custom avatar still takes precedence!
      expect(res.body.user.avatarUrl).toBe("https://storage.skillhill.dev/avatars/user-chosen-avatar.webp");
      expect(res.body.user.customAvatarUrl).toBe("https://storage.skillhill.dev/avatars/user-chosen-avatar.webp");
      expect(res.body.user.googleAvatarUrl).toBe("https://lh3.googleusercontent.com/new-google.jpg");

      // Verify DB update did NOT overwrite avatarUrl
      expect(findByIdAndUpdateSpy).toHaveBeenCalledWith(
        "65f1a2b3c4d5e6f7a8b9c0e3",
        {
          $set: {
            googleAvatarUrl: "https://lh3.googleusercontent.com/new-google.jpg",
          },
        },
        { new: true }
      );
    });
  });
});
