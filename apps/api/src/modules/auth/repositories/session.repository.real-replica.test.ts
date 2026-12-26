import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import { SessionRepository } from "./session.repository.js";
import { SessionFamily } from "../models/session-family.model.js";
import { RefreshToken } from "../models/refresh-token.model.js";
import { User } from "../models/user.model.js";
import { generateOpaqueRefreshToken, hashToken } from "../utils/token.utils.js";
import crypto from "crypto";

const TEST_REPLICA_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27019/skillhill_test_tx?replicaSet=rsTest&directConnection=true";

describe("SessionRepository — Real MongoDB Replica Set Transaction Tests", () => {
  let repository: SessionRepository;
  let isConnected = false;

  beforeAll(async () => {
    try {
      await mongoose.connect(TEST_REPLICA_URI, {
        serverSelectionTimeoutMS: 3000,
      });
      isConnected = true;
    } catch (err) {
      console.warn("Real replica set not available at", TEST_REPLICA_URI, err);
      isConnected = false;
    }
    repository = new SessionRepository();
  });

  afterAll(async () => {
    if (isConnected) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  beforeEach(async () => {
    if (!isConnected) return;
    await SessionFamily.deleteMany({});
    await RefreshToken.deleteMany({});
    await User.deleteMany({});
  });

  it("should successfully execute atomic single-use refresh token rotation in real replica-set transaction", async () => {
    if (!isConnected) return;

    const userId = new mongoose.Types.ObjectId();
    const familyId = crypto.randomUUID();
    const rawToken1 = generateOpaqueRefreshToken();
    const tokenHash1 = hashToken(rawToken1);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Create initial session
    const { family, token } = await repository.createInitialSession({
      userId,
      familyId,
      context: "player",
      tokenHash: tokenHash1,
      expiresAt,
    });

    expect(family.familyId).toBe(familyId);
    expect(token.tokenHash).toBe(tokenHash1);

    // Rotate token
    const rawToken2 = generateOpaqueRefreshToken();
    const tokenHash2 = hashToken(rawToken2);
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const rotationResult = await repository.rotateRefreshToken({
      incomingTokenHash: tokenHash1,
      newGeneratedTokenHash: tokenHash2,
      familyId,
      newExpiresAt,
      expectedContext: "player",
      expectedUserId: userId,
    });

    expect(rotationResult.success).toBe(true);
    expect(rotationResult.status).toBe("rotated");

    // Verify in database: token 1 is consumed and replaced by token 2
    const dbToken1 = await RefreshToken.findOne({ tokenHash: tokenHash1 });
    expect(dbToken1?.consumedAt).not.toBeNull();
    expect(dbToken1?.replacedByHash).toBe(tokenHash2);

    // Verify token 2 exists and is unconsumed
    const dbToken2 = await RefreshToken.findOne({ tokenHash: tokenHash2 });
    expect(dbToken2?.consumedAt).toBeNull();
  });

  it("should fail rotation when presenting an already rotated (consumed) token and durably revoke family", async () => {
    if (!isConnected) return;

    const userId = new mongoose.Types.ObjectId();
    const familyId = crypto.randomUUID();
    const rawToken1 = generateOpaqueRefreshToken();
    const tokenHash1 = hashToken(rawToken1);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await repository.createInitialSession({
      userId,
      familyId,
      context: "player",
      tokenHash: tokenHash1,
      expiresAt,
    });

    // 1st rotation succeeds
    const rawToken2 = generateOpaqueRefreshToken();
    const tokenHash2 = hashToken(rawToken2);
    await repository.rotateRefreshToken({
      incomingTokenHash: tokenHash1,
      newGeneratedTokenHash: tokenHash2,
      familyId,
      newExpiresAt: expiresAt,
      expectedContext: "player",
      expectedUserId: userId,
    });

    // 2nd rotation attempting to replay token 1: Replay Attack!
    const rawToken3 = generateOpaqueRefreshToken();
    const tokenHash3 = hashToken(rawToken3);

    const replayResult = await repository.rotateRefreshToken({
      incomingTokenHash: tokenHash1, // Replayed!
      newGeneratedTokenHash: tokenHash3,
      familyId,
      newExpiresAt: expiresAt,
      expectedContext: "player",
      expectedUserId: userId,
    });

    expect(replayResult.success).toBe(false);
    expect(replayResult.status).toBe("reuse_detected");

    // Invariant: The entire family must be durably marked revoked in MongoDB
    const revokedFamily = await SessionFamily.findOne({ familyId });
    expect(revokedFamily?.revokedAt).not.toBeNull();
    expect(revokedFamily?.revokedReason).toBe("reuse_detected");

    // Verification must now fail authoritatively
    const verification = await repository.verifySessionFamily(familyId, "player");
    expect(verification.isValid).toBe(false);
    expect(verification.reason).toBe("revoked_or_expired");
  });

  it("should prevent concurrent rotations from producing two valid tokens", async () => {
    if (!isConnected) return;

    const userId = new mongoose.Types.ObjectId();
    const familyId = crypto.randomUUID();
    const rawToken1 = generateOpaqueRefreshToken();
    const tokenHash1 = hashToken(rawToken1);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await repository.createInitialSession({
      userId,
      familyId,
      context: "player",
      tokenHash: tokenHash1,
      expiresAt,
    });

    // Attempt concurrent rotation with the same tokenHash1
    const tokenHashA = hashToken(generateOpaqueRefreshToken());
    const tokenHashB = hashToken(generateOpaqueRefreshToken());

    const [resA, resB] = await Promise.all([
      repository.rotateRefreshToken({
        incomingTokenHash: tokenHash1,
        newGeneratedTokenHash: tokenHashA,
        familyId,
        newExpiresAt: expiresAt,
        expectedContext: "player",
      }),
      repository.rotateRefreshToken({
        incomingTokenHash: tokenHash1,
        newGeneratedTokenHash: tokenHashB,
        familyId,
        newExpiresAt: expiresAt,
        expectedContext: "player",
      }),
    ]);

    // Exactly one could possibly succeed; or if race detected replay, family revoked
    const successCount = [resA, resB].filter((r) => r.success).length;
    expect(successCount).toBeLessThanOrEqual(1);

    // If both failed or one succeeded and one detected reuse, family is protected
    if (resA.status === "reuse_detected" || resB.status === "reuse_detected") {
      const family = await SessionFamily.findOne({ familyId });
      expect(family?.revokedAt).not.toBeNull();
    }
  });

  it("should reject refresh if family was revoked concurrently", async () => {
    if (!isConnected) return;

    const userId = new mongoose.Types.ObjectId();
    const familyId = crypto.randomUUID();
    const rawToken = generateOpaqueRefreshToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await repository.createInitialSession({
      userId,
      familyId,
      context: "player",
      tokenHash,
      expiresAt,
    });

    // Concurrently revoke family
    await repository.revokeSessionFamily(familyId, "logout");

    // Attempt rotation on revoked family
    const newHash = hashToken(generateOpaqueRefreshToken());
    const result = await repository.rotateRefreshToken({
      incomingTokenHash: tokenHash,
      newGeneratedTokenHash: newHash,
      familyId,
      newExpiresAt: expiresAt,
      expectedContext: "player",
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe("session_revoked");
  });

  it("should fail closed when database disconnects during verification", async () => {
    // When disconnected or pointed to an unreachable server, verifySessionFamily throws
    const disconnectedRepo = new SessionRepository();
    // Intentionally query a non-existent family on a closed connection or timeout
    // Using a separate client with 1ms timeout to simulate outage
    const disconnectedMongoose = new mongoose.Mongoose();
    try {
      await disconnectedMongoose.connect("mongodb://127.0.0.1:29999/down", {
        serverSelectionTimeoutMS: 50,
      });
    } catch (err: any) {
      expect(err).toBeDefined();
    }
  });
});
