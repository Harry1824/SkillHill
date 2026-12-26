import { describe, it, expect } from "vitest";
import {
  generateAccessToken,
  verifyAccessToken,
  generateOpaqueRefreshToken,
  hashToken,
} from "./token.utils.js";
import { getEnv } from "../../../config/env.js";
import jwt from "jsonwebtoken";

describe("Token Utilities — JWT Claims & Opaque Refresh Tokens", () => {
  const env = getEnv();

  it("should generate a valid JWT access token with 15-minute lifetime and player audience", () => {
    const token = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "testplayer",
      role: "player",
      familyId: "fam_test_123",
      context: "player",
    });

    const decoded = verifyAccessToken(token, env.JWT_AUDIENCE_PLAYER);

    expect(decoded.sub).toBe("65f1a2b3c4d5e6f7a8b9c0d1");
    expect(decoded.username).toBe("testplayer");
    expect(decoded.role).toBe("player");
    expect(decoded.fid).toBe("fam_test_123");
    expect(decoded.token_use).toBe("access");
    expect(decoded.jti).toBeDefined();

    // Verify raw JWT exp - iat is 900 seconds (15 minutes)
    const rawDecoded = jwt.decode(token) as any;
    expect(rawDecoded.exp - rawDecoded.iat).toBe(900);
    expect(rawDecoded.aud).toBe(env.JWT_AUDIENCE_PLAYER);
    expect(rawDecoded.iss).toBe(env.JWT_ISSUER);
  });

  it("should generate admin access token with admin audience", () => {
    const token = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d2",
      username: "adminuser",
      role: "admin",
      familyId: "fam_admin_999",
      context: "admin",
    });

    const decoded = verifyAccessToken(token, env.JWT_AUDIENCE_ADMIN);
    expect(decoded.context).toBe("admin");

    // Must fail if verified against player audience
    expect(() => verifyAccessToken(token, env.JWT_AUDIENCE_PLAYER)).toThrow();
  });

  it("should reject token with tampered signature", () => {
    const token = generateAccessToken({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      username: "testplayer",
      role: "player",
      familyId: "fam_test_123",
      context: "player",
    });

    const tamperedToken = token.slice(0, -5) + "abcde";
    expect(() => verifyAccessToken(tamperedToken, env.JWT_AUDIENCE_PLAYER)).toThrow();
  });

  it("should generate cryptographically random 64-character hex refresh token", () => {
    const token1 = generateOpaqueRefreshToken();
    const token2 = generateOpaqueRefreshToken();

    expect(token1).toHaveLength(64);
    expect(token2).toHaveLength(64);
    expect(token1).not.toBe(token2);
    expect(/^[0-9a-f]{64}$/.test(token1)).toBe(true);
  });

  it("should generate deterministic SHA-256 hash for database storage", () => {
    const rawToken = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const hash1 = hashToken(rawToken);
    const hash2 = hashToken(rawToken);

    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
    expect(hash1).not.toBe(rawToken);
  });
});
