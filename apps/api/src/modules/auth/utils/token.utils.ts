import jwt, { SignOptions, VerifyOptions } from "jsonwebtoken";
import crypto from "crypto";
import { getEnv } from "../../../config/env.js";
import { JwtTokenPayload, UserRole } from "@skillhill/contracts";
import { SessionContext } from "../models/session-family.model.js";

export interface GenerateAccessTokenParams {
  userId: string;
  username: string;
  role: UserRole;
  familyId: string;
  context: SessionContext;
}

/**
 * Generate a signed JWT access token with a 15-minute lifetime.
 * Explicitly binds user subject, session-family ID (fid), token ID (jti),
 * issuer, and role-scoped audience.
 */
export function generateAccessToken(params: GenerateAccessTokenParams): string {
  const env = getEnv();
  const jti = crypto.randomUUID();
  const audience =
    params.context === "admin" ? env.JWT_AUDIENCE_ADMIN : env.JWT_AUDIENCE_PLAYER;

  const payload: JwtTokenPayload = {
    sub: params.userId,
    username: params.username,
    role: params.role,
    fid: params.familyId,
    jti,
    token_use: "access",
    context: params.context,
    type: "access",
  };

  const signOptions: SignOptions = {
    issuer: env.JWT_ISSUER,
    audience,
    expiresIn: "15m",
    algorithm: "HS256",
  };

  return jwt.sign(payload, env.JWT_ACCESS_SECRET, signOptions);
}

/**
 * Verify signature, issuer, audience, and token_use claim of an access token.
 */
export function verifyAccessToken(
  token: string,
  expectedAudience: string
): JwtTokenPayload {
  const env = getEnv();

  const verifyOptions: VerifyOptions = {
    issuer: env.JWT_ISSUER,
    audience: expectedAudience,
    algorithms: ["HS256"],
  };

  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, verifyOptions) as unknown as JwtTokenPayload;

  if (decoded.token_use !== "access") {
    throw new Error("Invalid token purpose: expected access token");
  }

  if (!decoded.fid || !decoded.sub) {
    throw new Error("Malformed token payload: missing fid or sub");
  }

  return decoded;
}

/**
 * Generate a cryptographically random, 64-character hex opaque refresh token.
 */
export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Hash an opaque token using SHA-256 for persistent database storage.
 * Invariant: Raw refresh tokens are never stored in MongoDB or Redis.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}
