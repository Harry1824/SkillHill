import { Request, Response, NextFunction } from "express";
import { COOKIE_NAMES, UserRole } from "@skillhill/contracts";
import { getEnv } from "../config/env.js";
import { verifyAccessToken } from "../modules/auth/utils/token.utils.js";
import { SessionRepository } from "../modules/auth/repositories/session.repository.js";
import { User, IUser, AccountStatus } from "../modules/auth/models/user.model.js";
import { ISessionFamily, SessionContext } from "../modules/auth/models/session-family.model.js";
import { UnauthorizedError, ForbiddenError, ServiceUnavailableError } from "./error-handler.js";
import { logger } from "../infrastructure/logger.js";

// Express Request type augmentation
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: UserRole;
        accountStatus: AccountStatus;
        firstName?: string;
        lastName?: string;
        username?: string;
      };
      sessionFamily?: ISessionFamily;
      authContext?: SessionContext;
    }
  }
}

const sessionRepo = new SessionRepository();

/**
 * Extracts access token strictly from designated cookie or Authorization header.
 * Invariant: Never falls back to the other role's cookie.
 */
function extractToken(
  req: Request,
  designatedCookieName: string
): string | null {
  // 1. Designated cookie
  if (req.cookies && req.cookies[designatedCookieName]) {
    return req.cookies[designatedCookieName];
  }

  // 2. Bearer header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
}

/**
 * Generic core verification for protected routes.
 */
async function authenticateCore(
  req: Request,
  designatedCookie: string,
  expectedAudience: string,
  expectedContext: SessionContext
): Promise<void> {
  const token = extractToken(req, designatedCookie);
  if (!token) {
    throw new UnauthorizedError(`Authentication required: Missing ${designatedCookie} or Bearer token`);
  }

  // 1. Verify token signature, expiration, issuer, and audience
  let payload;
  try {
    payload = verifyAccessToken(token, expectedAudience);
  } catch (err) {
    throw new UnauthorizedError(
      err instanceof Error ? err.message : "Invalid or expired access token"
    );
  }

  // 2. Authoritatively verify session family status in MongoDB primary
  // Fail-closed with ServiceUnavailableError if database cannot verify
  let verification;
  try {
    verification = await sessionRepo.verifySessionFamily(payload.fid, expectedContext);
  } catch (err) {
    logger.error({ err, fid: payload.fid }, "Failed to verify session family with database");
    throw new ServiceUnavailableError("Session state verification temporarily unavailable");
  }

  if (!verification.isValid || !verification.family) {
    throw new UnauthorizedError("Session has expired, been revoked, or context mismatch");
  }

  // Assert user ID match
  if (verification.family.userId.toString() !== payload.sub) {
    throw new UnauthorizedError("Session ownership mismatch");
  }

  // 3. Authoritatively verify account status
  let user: (IUser & { _id: any }) | null = null;
  try {
    user = (await User.findById(payload.sub).read("primary").exec()) as (IUser & { _id: any }) | null;
  } catch (err) {
    logger.error({ err, userId: payload.sub }, "Failed to fetch user during auth check");
    throw new ServiceUnavailableError("User account verification temporarily unavailable");
  }

  if (!user || user.deletedAt) {
    throw new UnauthorizedError("Account not found or deactivated");
  }

  if (user.accountStatus === "banned") {
    throw new ForbiddenError("Account has been banned");
  }

  if (user.accountStatus === "inactive") {
    throw new ForbiddenError("Account is inactive");
  }

  // Enforce context matches account capabilities
  if (expectedContext === "admin" && user.role !== "admin") {
    throw new ForbiddenError("Administrator privileges required");
  }

  // Attach verified user and session to request
  req.user = {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    accountStatus: user.accountStatus,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
  };
  req.sessionFamily = verification.family;
  req.authContext = expectedContext;
}

/**
 * Middleware: Authenticates player access using sh_user_session.
 * Disallows fallback to admin cookie.
 */
export async function authenticatePlayer(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const env = getEnv();
  try {
    await authenticateCore(
      req,
      COOKIE_NAMES.USER_SESSION,
      env.JWT_AUDIENCE_PLAYER,
      "player"
    );
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Middleware: Optional player authentication.
 * If sh_user_session or Authorization header is present and valid, attaches req.user.
 * Otherwise, proceeds without error.
 */
export async function optionalPlayer(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const env = getEnv();
  try {
    await authenticateCore(
      req,
      COOKIE_NAMES.USER_SESSION,
      env.JWT_AUDIENCE_PLAYER,
      "player"
    );
  } catch {
    // Intentionally ignore auth failure in optional mode
  }
  next();
}

/**
 * Middleware: Authenticates admin access using sh_admin_session.
 * Disallows fallback to player cookie.
 */
export async function authenticateAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const env = getEnv();
  try {
    await authenticateCore(
      req,
      COOKIE_NAMES.ADMIN_SESSION,
      env.JWT_AUDIENCE_ADMIN,
      "admin"
    );
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Role-based authorization middleware.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError("Authentication required"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError("Insufficient permissions"));
    }

    next();
  };
}

/**
 * Operation-specific guard for flagged accounts.
 * Flagged accounts are permitted to authenticate and view read-only data,
 * but are strictly barred from high-risk mutations (such as KYC submission or prize claims).
 */
export function requireUnrestrictedAccount(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    return next(new UnauthorizedError("Authentication required"));
  }

  if (req.user.accountStatus === "flagged") {
    return next(
      new ForbiddenError("Account is currently flagged for security review. Action not permitted.")
    );
  }

  next();
}
