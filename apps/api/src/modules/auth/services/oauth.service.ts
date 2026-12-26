import crypto from "crypto";
import mongoose from "mongoose";
import { getEnv } from "../../../config/env.js";
import { User, IUser } from "../models/user.model.js";
import { SessionRepository } from "../repositories/session.repository.js";
import {
  generateAccessToken,
  generateOpaqueRefreshToken,
  hashToken,
} from "../utils/token.utils.js";
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
  ForbiddenError,
} from "../../../middleware/error-handler.js";
import { toUserProfileDto } from "./auth.service.js";
import { UserProfileDto } from "@skillhill/contracts";
import { logger } from "../../../infrastructure/logger.js";

import { consumeOAuthStateInRedis } from "../../../config/redis.js";
import { generateUniqueUsername } from "../utils/username.utils.js";
import { UserRewardBalance } from "../../typing-rewards/models/user-reward-balance.model.js";

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface OAuthInitResult {
  authorizationUrl: string;
  state: string;
  codeVerifier: string;
}

export interface OAuthCallbackResult {
  user: UserProfileDto;
  accessToken: string;
  rawRefreshToken: string;
  familyId: string;
}

export interface NormalizedOAuthUser {
  provider: "google" | "github";
  providerId: string;
  email: string;
  isEmailVerified: boolean;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
}

export class OAuthService {
  private sessionRepo: SessionRepository;

  constructor(sessionRepo = new SessionRepository()) {
    this.sessionRepo = sessionRepo;
  }

  /**
   * Generates a 64-character cryptographically secure state and PKCE verifier/challenge.
   */
  generateOAuthFlowParams(): {
    state: string;
    codeVerifier: string;
    codeChallenge: string;
  } {
    const state = crypto.randomBytes(32).toString("hex");
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");

    return { state, codeVerifier, codeChallenge };
  }

  /**
   * Timing-safe verification of OAuth state with strict length and hex format checks.
   */
  verifyState(incomingState: unknown, savedState: unknown): boolean {
    if (
      typeof incomingState !== "string" ||
      typeof savedState !== "string" ||
      incomingState.length !== 64 ||
      savedState.length !== 64
    ) {
      return false;
    }

    try {
      const incomingBuf = Buffer.from(incomingState, "hex");
      const savedBuf = Buffer.from(savedState, "hex");
      if (incomingBuf.length !== 32 || savedBuf.length !== 32) {
        return false;
      }
      return crypto.timingSafeEqual(incomingBuf, savedBuf);
    } catch {
      return false;
    }
  }

  /**
   * Timing-safe verification of OAuth state with strict length checks,
   * coupled with atomic single-use consumption in Redis to prevent callback replay attacks.
   */
  async verifyAndConsumeState(incomingState: unknown, savedState: unknown): Promise<boolean> {
    const isValidFormatAndMatch = this.verifyState(incomingState, savedState);
    if (!isValidFormatAndMatch) {
      return false;
    }

    // Atomic single-use consumption
    return consumeOAuthStateInRedis(incomingState as string);
  }

  /**
   * Get Google Authorization URL.
   */
  getGoogleAuthUrl(state: string, codeChallenge: string): string {
    const env = getEnv();
    const clientId = env.GOOGLE_CLIENT_ID || "mock-google-client-id";
    const redirectUri = env.GOOGLE_REDIRECT_URI || `${env.API_BASE_URL}/api/auth/oauth/google/callback`;

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      access_type: "offline",
      prompt: "consent",
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /**
   * Get GitHub Authorization URL.
   */
  getGitHubAuthUrl(state: string): string {
    const env = getEnv();
    const clientId = env.GITHUB_CLIENT_ID;
    const redirectUri =
      env.GITHUB_REDIRECT_URI || `${env.API_BASE_URL}/api/auth/oauth/github/callback`;

    if (!clientId) {
      throw new BadRequestError(
        "GitHub OAuth is not configured on this server (GITHUB_CLIENT_ID must be set)."
      );
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: "read:user user:email",
      state,
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  /**
   * Exchanges an authorization code with GitHub for an access token and fetches
   * the authenticated user's profile and verified primary email.
   */
  async exchangeGitHubCode(
    code: string,
    mockProfile?: NormalizedOAuthUser
  ): Promise<NormalizedOAuthUser> {
    if (mockProfile) {
      return mockProfile;
    }

    const env = getEnv();
    const clientId = env.GITHUB_CLIENT_ID;
    const clientSecret = env.GITHUB_CLIENT_SECRET;
    const redirectUri =
      env.GITHUB_REDIRECT_URI || `${env.API_BASE_URL}/api/auth/oauth/github/callback`;

    if (!clientId || !clientSecret) {
      throw new BadRequestError(
        "GitHub OAuth is not configured on this server (GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be set)."
      );
    }

    // 1. Exchange authorization code for access token
    let tokenRes: globalThis.Response;
    try {
      tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "User-Agent": "SkillHill-OAuth",
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      });
    } catch (err: any) {
      logger.error({ err: err?.message }, "Network error during GitHub token exchange");
      throw new BadRequestError("Failed to connect to GitHub OAuth service");
    }

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text().catch(() => "");
      logger.error({ status: tokenRes.status, body: errBody }, "GitHub token exchange failed");
      throw new BadRequestError("Failed to exchange authorization code with GitHub");
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      token_type?: string;
      error?: string;
      error_description?: string;
    };

    if (tokenData.error || !tokenData.access_token) {
      const errMsg = tokenData.error_description || tokenData.error || "Missing access token";
      logger.error({ error: tokenData.error, description: tokenData.error_description }, "GitHub OAuth token error");
      throw new BadRequestError(`GitHub OAuth error: ${errMsg}`);
    }

    const accessToken = tokenData.access_token;

    // 2. Fetch user profile from GitHub API
    let userRes: globalThis.Response;
    try {
      userRes = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "SkillHill-OAuth",
        },
      });
    } catch (err: any) {
      logger.error({ err: err?.message }, "Network error during GitHub user fetch");
      throw new BadRequestError("Failed to connect to GitHub API");
    }

    if (!userRes.ok) {
      const errBody = await userRes.text().catch(() => "");
      logger.error({ status: userRes.status, body: errBody }, "GitHub user fetch failed");
      throw new BadRequestError("Failed to fetch user profile from GitHub");
    }

    const userData = (await userRes.json()) as {
      id: number;
      login: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string;
    };

    if (!userData.id || !userData.login) {
      throw new BadRequestError("Incomplete user profile received from GitHub");
    }

    // 3. Resolve verified email
    let resolvedEmail = userData.email;
    let isEmailVerified = false;

    // Fetch user emails from GitHub to ensure verified email and handle private emails
    try {
      const emailsRes = await fetch("https://api.github.com/user/emails", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "SkillHill-OAuth",
        },
      });

      if (emailsRes.ok) {
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;

        if (Array.isArray(emails) && emails.length > 0) {
          const primaryVerified = emails.find((e) => e.primary && e.verified);
          if (primaryVerified) {
            resolvedEmail = primaryVerified.email;
            isEmailVerified = true;
          } else {
            const anyVerified = emails.find((e) => e.verified);
            if (anyVerified) {
              resolvedEmail = anyVerified.email;
              isEmailVerified = true;
            }
          }
        }
      }
    } catch (emailErr: any) {
      logger.warn({ err: emailErr?.message }, "Failed to fetch user emails from GitHub");
    }

    if (!resolvedEmail) {
      throw new BadRequestError(
        "Unable to retrieve an email address from your GitHub account. Please ensure a verified email exists on GitHub."
      );
    }

    if (!isEmailVerified) {
      throw new BadRequestError(
        "Your primary GitHub email address is not verified. Please verify it on GitHub before signing in."
      );
    }

    let firstName = userData.login;
    let lastName = "";
    if (userData.name && userData.name.trim()) {
      const parts = userData.name.trim().split(" ");
      firstName = parts[0];
      lastName = parts.slice(1).join(" ");
    }

    return {
      provider: "github",
      providerId: String(userData.id),
      email: resolvedEmail,
      isEmailVerified: true,
      firstName: firstName || userData.login,
      lastName: lastName || "",
      avatarUrl: userData.avatar_url,
    };
  }


  /**
   * Exchanges an authorization code with Google for tokens and fetches user profile.
   * If mockProfile is provided (e.g. for testing), it returns that mock profile.
   */
  async exchangeGoogleCode(
    code: string,
    codeVerifier?: string,
    mockProfile?: NormalizedOAuthUser
  ): Promise<NormalizedOAuthUser> {
    if (mockProfile) {
      return mockProfile;
    }

    const env = getEnv();
    const clientId = env.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    const clientSecret = env.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri =
      env.GOOGLE_REDIRECT_URI ||
      process.env.GOOGLE_REDIRECT_URI ||
      `${env.API_BASE_URL}/api/auth/oauth/google/callback`;

    if (!clientId || !clientSecret) {
      throw new BadRequestError(
        "Google OAuth is not configured on this server (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set)."
      );
    }

    const tokenParams = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    if (codeVerifier) {
      tokenParams.set("code_verifier", codeVerifier);
    }

    let tokenRes: globalThis.Response;
    try {
      tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenParams.toString(),
      });
    } catch (err: any) {
      logger.error({ err: err?.message }, "Network error during Google token exchange");
      throw new BadRequestError("Failed to connect to Google OAuth service");
    }

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text().catch(() => "");
      logger.error({ status: tokenRes.status, body: errBody }, "Google token exchange failed");
      throw new BadRequestError("Failed to exchange authorization code with Google");
    }

    const tokens = (await tokenRes.json()) as { access_token?: string; id_token?: string };
    if (!tokens.access_token) {
      throw new BadRequestError("Google token exchange did not return an access token");
    }

    let userinfoRes: globalThis.Response;
    try {
      userinfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
    } catch (err: any) {
      logger.error({ err: err?.message }, "Network error during Google userinfo retrieval");
      throw new BadRequestError("Failed to connect to Google userinfo service");
    }

    if (!userinfoRes.ok) {
      const errBody = await userinfoRes.text().catch(() => "");
      logger.error({ status: userinfoRes.status, body: errBody }, "Google userinfo fetch failed");
      throw new BadRequestError("Failed to fetch user profile from Google");
    }

    const data = (await userinfoRes.json()) as {
      sub: string;
      email?: string;
      email_verified?: boolean | string;
      given_name?: string;
      family_name?: string;
      name?: string;
      picture?: string;
    };

    if (!data.sub || !data.email) {
      throw new BadRequestError("Incomplete user profile received from Google");
    }

    const isEmailVerified = data.email_verified === true || data.email_verified === "true";

    // Validate Google ID token if present
    if (tokens.id_token) {
      try {
        const decoded = (await import("jsonwebtoken")).default.decode(tokens.id_token, { complete: true }) as {
          header: { alg: string; kid?: string };
          payload: {
            iss?: string;
            aud?: string | string[];
            sub?: string;
            email?: string;
            email_verified?: boolean | string;
            exp?: number;
          };
        } | null;

        if (decoded?.payload) {
          const payload = decoded.payload;
          const validIssuers = ["https://accounts.google.com", "accounts.google.com"];
          if (payload.iss && !validIssuers.includes(payload.iss)) {
            logger.warn({ iss: payload.iss }, "Google ID token untrusted issuer");
            throw new BadRequestError("Google ID token issuer is untrusted");
          }
          if (clientId && payload.aud) {
            const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
            if (!audList.includes(clientId)) {
              logger.warn({ aud: payload.aud, expected: clientId }, "Google ID token audience mismatch");
              throw new BadRequestError("Google ID token audience mismatch");
            }
          }
          if (payload.exp && payload.exp * 1000 < Date.now()) {
            logger.warn({ exp: payload.exp }, "Google ID token is expired");
            throw new BadRequestError("Google ID token is expired");
          }
          if (payload.sub && data.sub && payload.sub !== data.sub) {
            throw new BadRequestError("Google ID token subject does not match userinfo response");
          }
        }
      } catch (idTokenErr: any) {
        if (idTokenErr instanceof BadRequestError) throw idTokenErr;
        logger.warn({ err: idTokenErr?.message }, "Failed to verify Google ID token payload");
      }
    }

    return {
      provider: "google",
      providerId: data.sub,
      email: data.email,
      isEmailVerified,
      firstName: data.given_name || data.name?.split(" ")[0] || "Google",
      lastName: data.family_name || data.name?.split(" ").slice(1).join(" ") || "User",
      avatarUrl: data.picture,
    };
  }

  /**
   * Safe account-linking algorithm:
   * 1. Checks provider ID (googleId/githubId).
   * 2. Checks email match:
   *    - Rejects linking if existing local account has unverified email (prevents pre-hijacking).
   *    - Allows linking if existing local account has verified email.
   * 3. Creates new account if no matching email or provider ID exists.
   */
  async handleSafeAccountLinking(
    profile: NormalizedOAuthUser,
    ip?: string,
    userAgent?: string
  ): Promise<OAuthCallbackResult> {
    if (!profile.isEmailVerified) {
      throw new BadRequestError("OAuth account email is not verified by provider");
    }

    const normalizedEmail = profile.email.toLowerCase().trim();

    // 1. Check existing account by provider ID
    const query =
      profile.provider === "google"
        ? { googleId: profile.providerId }
        : { githubId: profile.providerId };

    let user = (await User.findOne(query).read("primary").exec()) as (IUser & { _id: any }) | null;

    if (user) {
      const updateSet: Record<string, any> = {};
      if (profile.provider === "google") {
        updateSet.googleAvatarUrl = profile.avatarUrl;
      } else {
        updateSet.githubAvatarUrl = profile.avatarUrl;
      }
      // Never overwrite a user's custom avatar on sign-in
      if (!user.customAvatarUrl && profile.avatarUrl) {
        updateSet.avatarUrl = profile.avatarUrl;
      }

      // Safe, idempotent repair for existing account missing username
      if (!user.username) {
        const candidateBase =
          (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
          user.email.split("@")[0] ||
          "player";
        updateSet.username = await generateUniqueUsername(candidateBase);
      }

      const updateRes: any = User.findByIdAndUpdate(
        user._id,
        { $set: updateSet },
        { new: true }
      );
      user = (updateRes && typeof updateRes.read === "function"
        ? await updateRes.read("primary").exec()
        : await updateRes) as (IUser & { _id: any }) | null;
    } else {
      // 2. Check existing account by email
      const existingUserByEmail = (await User.findOne({ email: normalizedEmail })
        .read("primary")
        .exec()) as (IUser & { _id: any }) | null;

      if (existingUserByEmail) {
        // Critical Security Invariant: Never link to an unverified email account!
        if (!existingUserByEmail.isEmailVerified) {
          logger.warn(
            { email: normalizedEmail, provider: profile.provider },
            "OAuth account linking rejected: Target local account email is unverified"
          );
          throw new ConflictError(
            "An unverified local account exists with this email address. Please log in with password to verify ownership before linking."
          );
        }

        // Safe to link because existing account already proved email ownership
        const updateField: Record<string, any> =
          profile.provider === "google"
            ? { googleId: profile.providerId, googleAvatarUrl: profile.avatarUrl }
            : { githubId: profile.providerId, githubAvatarUrl: profile.avatarUrl };

        if (!existingUserByEmail.customAvatarUrl && profile.avatarUrl) {
          updateField.avatarUrl = profile.avatarUrl;
        }

        if (!existingUserByEmail.username) {
          const candidateBase =
            (existingUserByEmail.firstName && existingUserByEmail.lastName
              ? `${existingUserByEmail.firstName}_${existingUserByEmail.lastName}`
              : existingUserByEmail.firstName) ||
            existingUserByEmail.email.split("@")[0] ||
            "player";
          updateField.username = await generateUniqueUsername(candidateBase);
        }

        const updateRes: any = User.findByIdAndUpdate(
          existingUserByEmail._id,
          { $set: updateField },
          { new: true }
        );
        user = (updateRes && typeof updateRes.read === "function"
          ? await updateRes.read("primary").exec()
          : await updateRes) as (IUser & { _id: any }) | null;
      } else {
        // 3. Create fresh user with concurrency conflict recovery and unique username provisioning
        const candidateBase =
          (profile.firstName && profile.lastName ? `${profile.firstName}_${profile.lastName}` : profile.firstName) ||
          profile.email.split("@")[0] ||
          "player";
        let provisionedUsername = await generateUniqueUsername(candidateBase);

        try {
          const newUser = await User.create({
            firstName: profile.firstName || "Player",
            lastName: profile.lastName || "",
            username: provisionedUsername,
            email: normalizedEmail,
            role: "user",
            accountStatus: "active",
            authProvider: profile.provider,
            googleId: profile.provider === "google" ? profile.providerId : undefined,
            githubId: profile.provider === "github" ? profile.providerId : undefined,
            googleAvatarUrl: profile.provider === "google" ? profile.avatarUrl : undefined,
            githubAvatarUrl: profile.provider === "github" ? profile.avatarUrl : undefined,
            avatarUrl: profile.avatarUrl,
            isEmailVerified: true,
            isPhoneVerified: false,
            kycStatus: "unsubmitted",
            competitiveRating: 1200,
            highestRating: 1200,
            division: "Intermediate",
            ratedContestCount: 0,
          });
          user = newUser as unknown as IUser & { _id: any };
        } catch (createErr: any) {
          if (createErr?.code === 11000) {
            // Concurrent request created user; fetch existing user
            const reloadQuery =
              profile.provider === "google"
                ? { $or: [{ googleId: profile.providerId }, { email: normalizedEmail }] }
                : { $or: [{ githubId: profile.providerId }, { email: normalizedEmail }] };
            user = (await User.findOne(reloadQuery).read("primary").exec()) as (IUser & { _id: any }) | null;

            // If collision was strictly on username, retry with randomized suffix
            if (!user) {
              provisionedUsername = await generateUniqueUsername(
                `${candidateBase}_${crypto.randomBytes(3).toString("hex")}`
              );
              const retryUser = await User.create({
                firstName: profile.firstName || "Player",
                lastName: profile.lastName || "",
                username: provisionedUsername,
                email: normalizedEmail,
                role: "user",
                accountStatus: "active",
                authProvider: profile.provider,
                googleId: profile.provider === "google" ? profile.providerId : undefined,
                githubId: profile.provider === "github" ? profile.providerId : undefined,
                googleAvatarUrl: profile.provider === "google" ? profile.avatarUrl : undefined,
                githubAvatarUrl: profile.provider === "github" ? profile.avatarUrl : undefined,
                avatarUrl: profile.avatarUrl,
                isEmailVerified: true,
                isPhoneVerified: false,
                kycStatus: "unsubmitted",
                competitiveRating: 1200,
                highestRating: 1200,
                division: "Intermediate",
                ratedContestCount: 0,
              });
              user = retryUser as unknown as IUser & { _id: any };
            }
          } else {
            throw createErr;
          }
        }
      }
    }

    if (!user) {
      throw new BadRequestError("Failed to resolve user account during OAuth flow");
    }

    // Atomically provision UserRewardBalance if not present
    if (
      mongoose.connection.readyState === 1 ||
      Boolean((UserRewardBalance.findOneAndUpdate as any)?.mock || (UserRewardBalance.findOneAndUpdate as any)?._isMockFunction)
    ) {
      try {
        const balQuery: any = UserRewardBalance.findOneAndUpdate(
          { userId: user._id },
          {
            $setOnInsert: {
              userId: user._id,
              availablePoints: 0,
              totalEarnedPoints: 0,
              totalRedeemedPoints: 0,
            },
          },
          { upsert: true, new: true }
        );
        if (balQuery && typeof balQuery.exec === "function") {
          await balQuery.exec();
        } else if (balQuery) {
          await balQuery;
        }
      } catch (balErr) {
        logger.warn({ userId: user._id, err: (balErr as any)?.message }, "Notice: UserRewardBalance already initialized or replica race");
      }
    }

    if (user.accountStatus === "banned") {
      throw new ForbiddenError("Account has been banned");
    }
    if (user.accountStatus === "inactive") {
      throw new ForbiddenError("Account is inactive");
    }

    // 4. Issue SessionFamily and initial tokens
    const familyId = crypto.randomUUID();
    const rawRefreshToken = generateOpaqueRefreshToken();
    const tokenHash = hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.sessionRepo.createInitialSession({
      userId: user._id,
      familyId,
      context: "player",
      tokenHash,
      expiresAt,
      userAgent,
      ipAddress: ip,
    });

    const username =
      user.username ||
      (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
      "player";

    const accessToken = generateAccessToken({
      userId: user._id.toString(),
      username,
      role: user.role,
      familyId,
      context: "player",
    });

    await User.findByIdAndUpdate(user._id, { $set: { lastLoginAt: new Date() } });

    return {
      user: toUserProfileDto(user),
      accessToken,
      rawRefreshToken,
      familyId,
    };
  }
}
