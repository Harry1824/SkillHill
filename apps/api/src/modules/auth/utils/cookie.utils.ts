import { Response, CookieOptions } from "express";
import { getEnv } from "../../../config/env.js";
import { COOKIE_NAMES } from "@skillhill/contracts";
import { SessionContext } from "../models/session-family.model.js";

const ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function getBaseCookieOptions(): CookieOptions {
  const env = getEnv();
  const isProd = env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE || isProd,
    sameSite: "lax",
    domain: env.COOKIE_DOMAIN || undefined,
  };
}

/**
 * Sets isolated session and refresh cookies for the specified context (player or admin).
 */
export function setAuthCookies(
  res: Response,
  context: SessionContext,
  accessToken: string,
  rawRefreshToken: string
): void {
  const base = getBaseCookieOptions();

  if (context === "admin") {
    // Admin access cookie: Path /
    res.cookie(COOKIE_NAMES.ADMIN_SESSION, accessToken, {
      ...base,
      path: "/",
      maxAge: ACCESS_TOKEN_MAX_AGE_MS,
    });

    // Admin refresh cookie: Path /api/admin/auth
    res.cookie(COOKIE_NAMES.ADMIN_REFRESH, rawRefreshToken, {
      ...base,
      path: "/api/admin/auth",
      maxAge: REFRESH_TOKEN_MAX_AGE_MS,
    });
  } else {
    // Player access cookie: Path /
    res.cookie(COOKIE_NAMES.USER_SESSION, accessToken, {
      ...base,
      path: "/",
      maxAge: ACCESS_TOKEN_MAX_AGE_MS,
    });

    // Player refresh cookie: Path /api/auth
    res.cookie(COOKIE_NAMES.USER_REFRESH, rawRefreshToken, {
      ...base,
      path: "/api/auth",
      maxAge: REFRESH_TOKEN_MAX_AGE_MS,
    });
  }
}

/**
 * Clear only the cookies belonging to the affected player or administrator session context.
 * Invariant: Uses exact matching paths to ensure complete cookie deletion across browsers.
 */
export function clearAuthCookies(res: Response, context: SessionContext): void {
  const base = getBaseCookieOptions();

  if (context === "admin") {
    res.clearCookie(COOKIE_NAMES.ADMIN_SESSION, { ...base, path: "/" });
    res.clearCookie(COOKIE_NAMES.ADMIN_REFRESH, { ...base, path: "/api/admin/auth" });
  } else {
    res.clearCookie(COOKIE_NAMES.USER_SESSION, { ...base, path: "/" });
    res.clearCookie(COOKIE_NAMES.USER_REFRESH, { ...base, path: "/api/auth" });
  }
}
