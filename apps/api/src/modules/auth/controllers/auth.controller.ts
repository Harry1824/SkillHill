import { Request, Response, NextFunction } from "express";
import {
  RegisterRequestSchema,
  LoginRequestSchema,
  ForgotPasswordRequestSchema,
  ResetPasswordRequestSchema,
  COOKIE_NAMES,
} from "@skillhill/contracts";
import { AuthService } from "../services/auth.service.js";
import { OAuthService } from "../services/oauth.service.js";
import { setAuthCookies, clearAuthCookies, getBaseCookieOptions } from "../utils/cookie.utils.js";
import { UnauthorizedError, BadRequestError } from "../../../middleware/error-handler.js";
import { getEnv } from "../../../config/env.js";
import { sanitizePlayerDestination } from "../utils/redirect.utils.js";

const authService = new AuthService();
const oauthService = new OAuthService();

const OAUTH_COOKIE_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes

function getFrontendUrl(): string {
  const env = getEnv();
  return (
    env.FRONTEND_URL ||
    process.env.FRONTEND_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (env.CORS_ORIGINS && env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS[0] : "http://localhost:3000")
  );
}

export class AuthController {
  /**
   * POST /api/auth/register
   */
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validatedInput = RegisterRequestSchema.parse(req.body);
      const user = await authService.register(validatedInput);
      res.status(201).json({ success: true, data: { user }, user });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/login
   */
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validatedInput = LoginRequestSchema.parse(req.body);
      const result = await authService.login(
        validatedInput,
        "player",
        req.ip,
        req.headers["user-agent"]
      );

      setAuthCookies(res, "player", result.accessToken, result.rawRefreshToken);

      res.status(200).json({
        success: true,
        data: { user: result.user },
        user: result.user,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/refresh
   * Single-use rotation within a MongoDB transaction.
   */
  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken =
        req.cookies?.[COOKIE_NAMES.USER_REFRESH] || req.body?.refreshToken;

      if (!rawRefreshToken) {
        throw new UnauthorizedError("Refresh token missing from cookie or request body");
      }

      const result = await authService.refreshSession(rawRefreshToken, "player");

      setAuthCookies(res, "player", result.accessToken, result.rawRefreshToken);

      res.status(200).json({
        success: true,
        message: "Session refreshed successfully",
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/logout
   */
  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const familyId = req.sessionFamily?.familyId;
      if (familyId) {
        await authService.logout(familyId);
      }
      clearAuthCookies(res, "player");
      res.status(200).json({ success: true, message: "Logged out successfully" });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/auth/me
   */
  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }
      const user = await authService.getCurrentUser(req.user.id);
      res.status(200).json({ success: true, data: user, user });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/auth/oauth/google
   */
  oauthGoogle(req: Request, res: Response): void {
    const rawFrom = (req.query.from || req.query.returnTo) as string | undefined;
    const sanitizedFrom = sanitizePlayerDestination(rawFrom);
    const { state, codeVerifier, codeChallenge } = oauthService.generateOAuthFlowParams();
    const base = getBaseCookieOptions();

    res.cookie("sh_oauth_google", JSON.stringify({ state, codeVerifier, from: sanitizedFrom }), {
      ...base,
      path: "/api/auth/oauth/google",
      maxAge: OAUTH_COOKIE_MAX_AGE_MS,
    });

    const url = oauthService.getGoogleAuthUrl(state, codeChallenge);
    if (req.query.redirect === "false") {
      res.json({ success: true, url });
    } else {
      res.redirect(url);
    }
  }

  /**
   * GET/POST /api/auth/oauth/google/callback
   */
  async oauthGoogleCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
    const frontendUrl = getFrontendUrl();
    const isBrowserNavigation = req.accepts("html") && !req.xhr && !req.headers["x-skillhill-client"];

    try {
      // 1. Check for provider error reported by Google (e.g. user cancelled: ?error=access_denied)
      const providerError = (req.query.error || req.body?.error) as string | undefined;
      if (providerError) {
        const errorDesc = (req.query.error_description || req.body?.error_description || providerError) as string;
        res.clearCookie("sh_oauth_google", { ...getBaseCookieOptions(), path: "/api/auth/oauth/google" });
        if (isBrowserNavigation) {
          return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(errorDesc)}`);
        }
        throw new BadRequestError(`Google OAuth error: ${errorDesc}`);
      }

      const incomingState = (req.query.state || req.body?.state) as string;
      const code = (req.query.code || req.body?.code) as string;

      if (!code) {
        res.clearCookie("sh_oauth_google", { ...getBaseCookieOptions(), path: "/api/auth/oauth/google" });
        if (isBrowserNavigation) {
          return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent("Missing authorization code from Google")}`);
        }
        throw new BadRequestError("Missing authorization code from Google");
      }

      const cookieData = req.cookies?.["sh_oauth_google"];
      let savedState: string | undefined;
      let savedCodeVerifier: string | undefined;
      let savedFrom: string | undefined;

      if (cookieData) {
        try {
          const parsed = JSON.parse(cookieData);
          savedState = parsed.state;
          savedCodeVerifier = parsed.codeVerifier;
          savedFrom = parsed.from;
        } catch {
          // malformed cookie
        }
      }

      const isValidState = await oauthService.verifyAndConsumeState(incomingState, savedState);
      if (!isValidState) {
        res.clearCookie("sh_oauth_google", { ...getBaseCookieOptions(), path: "/api/auth/oauth/google" });
        if (isBrowserNavigation) {
          return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent("Invalid, expired, or replayed OAuth state. Please try signing in again.")}`);
        }
        throw new BadRequestError("Invalid, expired, or replayed OAuth state");
      }

      // External mock hook for automated tests or real token exchange
      const mockProfile = (req as any).mockOAuthProfile;
      const profile = await oauthService.exchangeGoogleCode(code, savedCodeVerifier, mockProfile);

      const result = await oauthService.handleSafeAccountLinking(
        profile,
        req.ip,
        req.headers["user-agent"]
      );

      res.clearCookie("sh_oauth_google", { ...getBaseCookieOptions(), path: "/api/auth/oauth/google" });
      setAuthCookies(res, "player", result.accessToken, result.rawRefreshToken);

      const destination = sanitizePlayerDestination(savedFrom);
      if (isBrowserNavigation) {
        res.redirect(`${frontendUrl}${destination}`);
      } else {
        res.status(200).json({ success: true, user: result.user, redirectUrl: `${frontendUrl}${destination}` });
      }
    } catch (err: any) {
      res.clearCookie("sh_oauth_google", { ...getBaseCookieOptions(), path: "/api/auth/oauth/google" });
      if (isBrowserNavigation) {
        const errorMsg = err.message || "Failed to complete Google authentication";
        res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(errorMsg)}`);
      } else {
        next(err);
      }
    }
  }

  /**
   * GET /api/auth/oauth/github
   */
  oauthGithub(req: Request, res: Response, next: NextFunction): void {
    const frontendUrl = getFrontendUrl();
    const isBrowserNavigation = req.accepts("html") && !req.xhr && !req.headers["x-skillhill-client"];

    try {
      const rawFrom = (req.query.from || req.query.returnTo) as string | undefined;
      const sanitizedFrom = sanitizePlayerDestination(rawFrom);
      const { state, codeVerifier } = oauthService.generateOAuthFlowParams();
      const base = getBaseCookieOptions();

      res.cookie("sh_oauth_github", JSON.stringify({ state, codeVerifier, from: sanitizedFrom }), {
        ...base,
        path: "/api/auth/oauth/github",
        maxAge: OAUTH_COOKIE_MAX_AGE_MS,
      });

      const url = oauthService.getGitHubAuthUrl(state);
      if (req.query.redirect === "false") {
        res.json({ success: true, url });
      } else {
        res.redirect(url);
      }
    } catch (err: any) {
      if (isBrowserNavigation) {
        const errorMsg = err.message || "Failed to initialize GitHub authentication";
        res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(errorMsg)}`);
      } else {
        next(err);
      }
    }
  }

  /**
   * GET/POST /api/auth/oauth/github/callback
   */
  async oauthGithubCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
    const frontendUrl = getFrontendUrl();
    const isBrowserNavigation = req.accepts("html") && !req.xhr && !req.headers["x-skillhill-client"];

    try {
      const providerError = (req.query.error || req.body?.error) as string | undefined;
      if (providerError) {
        const errorDesc = (req.query.error_description || req.body?.error_description || providerError) as string;
        res.clearCookie("sh_oauth_github", { ...getBaseCookieOptions(), path: "/api/auth/oauth/github" });
        if (isBrowserNavigation) {
          return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(errorDesc)}`);
        }
        throw new BadRequestError(`GitHub OAuth error: ${errorDesc}`);
      }

      const incomingState = (req.query.state || req.body?.state) as string;
      const code = (req.query.code || req.body?.code) as string;

      if (!code) {
        res.clearCookie("sh_oauth_github", { ...getBaseCookieOptions(), path: "/api/auth/oauth/github" });
        if (isBrowserNavigation) {
          return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent("Missing authorization code from GitHub")}`);
        }
        throw new BadRequestError("Missing authorization code from GitHub");
      }

      const cookieData = req.cookies?.["sh_oauth_github"];
      let savedState: string | undefined;
      let savedFrom: string | undefined;

      if (cookieData) {
        try {
          const parsed = JSON.parse(cookieData);
          savedState = parsed.state;
          savedFrom = parsed.from;
        } catch {
          // malformed cookie
        }
      }

      const isValidState = await oauthService.verifyAndConsumeState(incomingState, savedState);
      if (!isValidState) {
        res.clearCookie("sh_oauth_github", { ...getBaseCookieOptions(), path: "/api/auth/oauth/github" });
        if (isBrowserNavigation) {
          return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent("Invalid, expired, or replayed OAuth state. Please try signing in again.")}`);
        }
        throw new BadRequestError("Invalid, expired, or replayed OAuth state");
      }

      const mockProfile = (req as any).mockOAuthProfile;
      const profile = await oauthService.exchangeGitHubCode(code, mockProfile);

      const result = await oauthService.handleSafeAccountLinking(
        profile,
        req.ip,
        req.headers["user-agent"]
      );

      res.clearCookie("sh_oauth_github", { ...getBaseCookieOptions(), path: "/api/auth/oauth/github" });
      setAuthCookies(res, "player", result.accessToken, result.rawRefreshToken);

      const destination = sanitizePlayerDestination(savedFrom);
      if (isBrowserNavigation) {
        res.redirect(`${frontendUrl}${destination}`);
      } else {
        res.status(200).json({ success: true, user: result.user, redirectUrl: `${frontendUrl}${destination}` });
      }
    } catch (err: any) {
      res.clearCookie("sh_oauth_github", { ...getBaseCookieOptions(), path: "/api/auth/oauth/github" });
      if (isBrowserNavigation) {
        const errorMsg = err.message || "Failed to complete GitHub authentication";
        res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(errorMsg)}`);
      } else {
        next(err);
      }
    }
  }

  /**
   * PUT /api/auth/profile
   */
  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }
      const updatedUser = await authService.updateProfile(req.user.id, {
        firstName: req.body.firstName,
        lastName: req.body.lastName,
        username: req.body.username,
        avatarUrl: req.body.avatarUrl,
      });
      res.status(200).json({ success: true, user: updatedUser });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PUT /api/auth/change-password
   */
  async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
        throw new BadRequestError("Valid current password and new password (min 8 characters) required");
      }
      await authService.changePassword(req.user.id, currentPassword, newPassword);
      res.status(200).json({ success: true, message: "Password updated successfully" });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/forgot-password
   * Initiates password reset with anti-enumeration protection.
   */
  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = ForgotPasswordRequestSchema.parse(req.body);
      const result = await authService.requestPasswordReset(input.email, req.ip);
      res.status(200).json({ success: true, message: result.message });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/reset-password
   * Finalizes password reset using one-time token and revokes active sessions.
   */
  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = ResetPasswordRequestSchema.parse(req.body);
      const result = await authService.resetPassword(input.token, input.password);
      res.status(200).json({ success: true, message: result.message });
    } catch (err) {
      next(err);
    }
  }
}


