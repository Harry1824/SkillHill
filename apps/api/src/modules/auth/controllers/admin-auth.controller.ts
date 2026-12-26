import { Request, Response, NextFunction } from "express";
import { LoginRequestSchema, COOKIE_NAMES } from "@skillhill/contracts";
import { AuthService } from "../services/auth.service.js";
import { setAuthCookies, clearAuthCookies } from "../utils/cookie.utils.js";
import { UnauthorizedError, BadRequestError } from "../../../middleware/error-handler.js";

const authService = new AuthService();

export class AdminAuthController {
  /**
   * POST /api/admin/auth/login
   */
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validatedInput = LoginRequestSchema.parse(req.body);
      const result = await authService.login(
        validatedInput,
        "admin",
        req.ip,
        req.headers["user-agent"]
      );

      setAuthCookies(res, "admin", result.accessToken, result.rawRefreshToken);

      res.status(200).json({
        success: true,
        user: result.user,
        data: { user: result.user },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/auth/refresh
   */
  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken =
        req.cookies?.[COOKIE_NAMES.ADMIN_REFRESH] || req.body?.refreshToken;

      if (!rawRefreshToken) {
        throw new UnauthorizedError("Admin refresh token missing from cookie or request body");
      }

      const result = await authService.refreshSession(rawRefreshToken, "admin");

      setAuthCookies(res, "admin", result.accessToken, result.rawRefreshToken);

      res.status(200).json({
        success: true,
        message: "Admin session refreshed successfully",
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/auth/logout
   */
  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const familyId = req.sessionFamily?.familyId;
      if (familyId) {
        await authService.logout(familyId);
      }
      clearAuthCookies(res, "admin");
      res.status(200).json({ success: true, message: "Admin logged out successfully" });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/admin/auth/me
   */
  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Admin authentication required");
      }
      const user = await authService.getCurrentUser(req.user.id);
      res.status(200).json({ success: true, user });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/auth/revoke-session/:familyId
   * Admin session revocation
   */
  async revokeSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const familyId = req.params.familyId || req.body?.familyId;
      if (!familyId) {
        throw new BadRequestError("familyId is required");
      }

      const revoked = await authService.adminRevokeSession(familyId);
      res.status(200).json({
        success: true,
        revoked,
        message: revoked ? "Session family revoked successfully" : "Session family not found or already revoked",
      });
    } catch (err) {
      next(err);
    }
  }
}
