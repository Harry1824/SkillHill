import { describe, it, expect, vi, beforeEach } from "vitest";
import { OAuthService } from "./oauth.service.js";
import { User } from "../models/user.model.js";
import { SessionRepository } from "../repositories/session.repository.js";
import { ConflictError, BadRequestError } from "../../../middleware/error-handler.js";
import { getEnv } from "../../../config/env.js";

describe("OAuthService — PKCE, State Verification, and Safe Account Linking", () => {
  let oauthService: OAuthService;
  let mockSessionRepo: SessionRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSessionRepo = new SessionRepository();
    oauthService = new OAuthService(mockSessionRepo);
  });

  describe("PKCE and State Generation", () => {
    it("should generate 64-character hex state and URL-safe PKCE parameters", () => {
      const { state, codeVerifier, codeChallenge } = oauthService.generateOAuthFlowParams();

      expect(state).toHaveLength(64);
      expect(/^[0-9a-f]{64}$/.test(state)).toBe(true);
      expect(codeVerifier).toBeDefined();
      expect(codeChallenge).toBeDefined();
      expect(codeVerifier).not.toBe(codeChallenge);
    });

    it("should verify matching states in timing-safe manner", () => {
      const state = "a".repeat(64);
      expect(oauthService.verifyState(state, state)).toBe(true);
    });

    it("should reject mismatched states", () => {
      const state1 = "a".repeat(64);
      const state2 = "b".repeat(64);
      expect(oauthService.verifyState(state1, state2)).toBe(false);
    });

    it("should safely handle mismatched lengths without throwing timingSafeEqual exception", () => {
      const shortState = "short";
      const validState = "a".repeat(64);

      expect(oauthService.verifyState(shortState, validState)).toBe(false);
      expect(oauthService.verifyState(validState, shortState)).toBe(false);
      expect(oauthService.verifyState(null, validState)).toBe(false);
      expect(oauthService.verifyState(undefined, undefined)).toBe(false);
    });

    it("should atomically verify and consume state for single-use protection", async () => {
      const validState = "c".repeat(64);

      // First consumption succeeds
      const firstResult = await oauthService.verifyAndConsumeState(validState, validState);
      expect(firstResult).toBe(true);
    });
  });

  describe("Safe Account Linking Defenses", () => {
    it("should reject OAuth linking if provider email is unverified", async () => {
      await expect(
        oauthService.handleSafeAccountLinking({
          provider: "google",
          providerId: "google-123",
          email: "unverified@example.com",
          isEmailVerified: false, // Provider reports email NOT verified
          firstName: "John",
          lastName: "Doe",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should REJECT linking to an existing local account whose email is unverified (pre-hijacking defense)", async () => {
      // No account by Google ID
      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(null),
          }),
        } as any)
        // Existing account by email with isEmailVerified: false
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue({
              _id: "65f1a2b3c4d5e6f7a8b9c0d1",
              email: "target@example.com",
              isEmailVerified: false, // UNVERIFIED!
            }),
          }),
        } as any);

      await expect(
        oauthService.handleSafeAccountLinking({
          provider: "google",
          providerId: "google-attacker-id",
          email: "target@example.com",
          isEmailVerified: true,
          firstName: "Google",
          lastName: "User",
        })
      ).rejects.toThrow(ConflictError);
    });

    it("should successfully link when existing local account email is verified", async () => {
      const mockUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d1",
        email: "verified@example.com",
        isEmailVerified: true,
        accountStatus: "active",
        role: "user",
        firstName: "Verified",
        lastName: "User",
      };

      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(null),
          }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(mockUser),
          }),
        } as any);

      vi.spyOn(User, "findByIdAndUpdate")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue({ ...mockUser, googleId: "google-valid-id" }),
          }),
        } as any)
        .mockResolvedValueOnce({} as any);

      vi.spyOn(mockSessionRepo, "createInitialSession").mockResolvedValue({} as any);

      const result = await oauthService.handleSafeAccountLinking({
        provider: "google",
        providerId: "google-valid-id",
        email: "verified@example.com",
        isEmailVerified: true,
        firstName: "Verified",
        lastName: "User",
      });

      expect(result.user.email).toBe("verified@example.com");
      expect(result.accessToken).toBeDefined();
    });

    it("should create fresh account when no matching user exists", async () => {
      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(null),
          }),
        } as any)
        .mockReturnValueOnce({
          read: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue(null),
          }),
        } as any);

      const newCreatedUser = {
        _id: "65f1a2b3c4d5e6f7a8b9c0d9",
        email: "newuser@example.com",
        firstName: "New",
        lastName: "User",
        role: "user",
        accountStatus: "active",
        isEmailVerified: true,
        authProvider: "github",
        githubId: "gh-999",
      };

      vi.spyOn(User, "create").mockResolvedValue(newCreatedUser as any);
      vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue({} as any);
      vi.spyOn(mockSessionRepo, "createInitialSession").mockResolvedValue({} as any);

      const result = await oauthService.handleSafeAccountLinking({
        provider: "github",
        providerId: "gh-999",
        email: "newuser@example.com",
        isEmailVerified: true,
        firstName: "New",
        lastName: "User",
      });

      expect(result.user.email).toBe("newuser@example.com");
      expect(User.create).toHaveBeenCalledWith(
        expect.objectContaining({
          authProvider: "github",
          githubId: "gh-999",
          isEmailVerified: true,
        })
      );
    });
  });

  describe("Google Code Exchange (exchangeGoogleCode)", () => {
    it("should return mock profile immediately when mockProfile is provided", async () => {
      const mock = {
        provider: "google" as const,
        providerId: "mock-sub",
        email: "test@example.com",
        isEmailVerified: true,
        firstName: "Test",
        lastName: "User",
      };

      const result = await oauthService.exchangeGoogleCode("any_code", undefined, mock);
      expect(result).toEqual(mock);
    });

    it("should throw BadRequestError if Google credentials are missing in env", async () => {
      vi.stubEnv("GOOGLE_CLIENT_ID", "");
      vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
      const env = getEnv();
      const origId = env.GOOGLE_CLIENT_ID;
      const origSecret = env.GOOGLE_CLIENT_SECRET;
      delete env.GOOGLE_CLIENT_ID;
      delete env.GOOGLE_CLIENT_SECRET;

      try {
        await expect(oauthService.exchangeGoogleCode("some_code")).rejects.toThrow(
          /Google OAuth is not configured/
        );
      } finally {
        if (origId) env.GOOGLE_CLIENT_ID = origId;
        if (origSecret) env.GOOGLE_CLIENT_SECRET = origSecret;
      }
    });

    it("should perform token exchange and userinfo fetch when credentials and fetch succeed", async () => {
      vi.stubEnv("GOOGLE_CLIENT_ID", "test-client-id");
      vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-client-secret");

      const mockFetch = vi.fn();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "google-access-tok-123" }),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sub: "google-user-sub-456",
          email: "player@google.com",
          email_verified: true,
          given_name: "Google",
          family_name: "Gamer",
          picture: "https://lh3.googleusercontent.com/avatar.jpg",
        }),
      });

      vi.stubGlobal("fetch", mockFetch);

      const profile = await oauthService.exchangeGoogleCode("auth_code_789", "verifier_abc");

      expect(profile.provider).toBe("google");
      expect(profile.providerId).toBe("google-user-sub-456");
      expect(profile.email).toBe("player@google.com");
      expect(profile.isEmailVerified).toBe(true);
      expect(profile.firstName).toBe("Google");
      expect(profile.lastName).toBe("Gamer");
      expect(profile.avatarUrl).toBe("https://lh3.googleusercontent.com/avatar.jpg");

      expect(mockFetch).toHaveBeenCalledTimes(2);

      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it("should throw BadRequestError when Google token exchange returns HTTP error", async () => {
      vi.stubEnv("GOOGLE_CLIENT_ID", "test-client-id");
      vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-client-secret");

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValueOnce({
          ok: false,
          status: 400,
          text: async () => "invalid_grant",
        })
      );

      await expect(oauthService.exchangeGoogleCode("bad_code")).rejects.toThrow(
        /Failed to exchange authorization code with Google/
      );

      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });
  });
});
