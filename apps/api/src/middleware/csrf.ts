import { Request, Response, NextFunction } from "express";
import { getEnv } from "../config/env.js";
import { ForbiddenError } from "./error-handler.js";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Normalizes origin URL by stripping trailing slashes.
 */
function normalizeOrigin(origin: string): string {
  try {
    const url = new URL(origin);
    return `${url.protocol}//${url.host}`;
  } catch {
    return origin.replace(/\/+$/, "");
  }
}

/**
 * CSRF Protection Middleware
 *
 * Defense-in-depth:
 * 1. Requires allowed Origin or Referer on state-changing methods.
 * 2. Requires X-SkillHill-Client: 1 header.
 * 3. Exempts OAuth callback endpoints (which use cryptographically secure state and PKCE).
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  // Read-only methods are safe from CSRF
  if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
    return next();
  }

  // OAuth callbacks handle CSRF independently via cryptographically secure state and PKCE
  if (req.path.includes("/oauth/") && req.path.includes("/callback")) {
    return next();
  }

  const env = getEnv();
  const allowedOrigins = new Set(env.CORS_ORIGINS.map(normalizeOrigin));

  // In test mode without custom origins configured, allow test requests if origin is localhost or test
  const originHeader = req.headers.origin as string | undefined;
  const refererHeader = req.headers.referer as string | undefined;

  let requestOrigin: string | null = null;

  if (originHeader) {
    requestOrigin = normalizeOrigin(originHeader);
  } else if (refererHeader) {
    try {
      const refererUrl = new URL(refererHeader);
      requestOrigin = normalizeOrigin(`${refererUrl.protocol}//${refererUrl.host}`);
    } catch {
      requestOrigin = null;
    }
  }

  // If request has cookie authentication or is a mutating request from a browser, validate Origin/Referer
  const hasAuthCookie = Boolean(
    req.cookies?.["sh_user_session"] ||
    req.cookies?.["sh_admin_session"] ||
    req.cookies?.["sh_user_refresh"] ||
    req.cookies?.["sh_admin_refresh"]
  );

  if (!requestOrigin) {
    // Missing origin on cookie-authenticated mutation is rejected
    if (hasAuthCookie) {
      throw new ForbiddenError("CSRF protection: Missing Origin or Referer header");
    }
  } else if (!allowedOrigins.has(requestOrigin)) {
    const isLocalDev =
      env.NODE_ENV !== "production" &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin);
    if (!isLocalDev) {
      throw new ForbiddenError(`CSRF protection: Untrusted origin '${requestOrigin}'`);
    }
  }

  // Enforce custom header for all mutating API requests
  const customHeader = req.headers["x-skillhill-client"];
  if (customHeader !== "1") {
    throw new ForbiddenError("CSRF protection: Missing or invalid 'X-SkillHill-Client: 1' header");
  }

  next();
}
