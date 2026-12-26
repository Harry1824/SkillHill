import mongoose, { ClientSession } from "mongoose";
import { logger } from "../../../infrastructure/logger.js";
import { markFamilyRevokedInRedis, isFamilyRevokedInRedis } from "../../../config/redis.js";
import {
  SessionFamily,
  ISessionFamily,
  FamilyRevocationReason,
  SessionContext,
} from "../models/session-family.model.js";
import { RefreshToken, IRefreshToken } from "../models/refresh-token.model.js";

export interface SessionVerificationResult {
  isValid: boolean;
  reason?: "revoked_in_cache" | "revoked_or_expired" | "not_found" | "context_mismatch";
  family?: ISessionFamily;
}

export interface CreateSessionParams {
  userId: mongoose.Types.ObjectId;
  familyId: string;
  context: SessionContext;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ipAddress?: string;
}

export interface RotationParams {
  incomingTokenHash: string;
  newGeneratedTokenHash: string;
  familyId: string;
  newExpiresAt: Date;
  expectedContext?: SessionContext;
  expectedUserId?: mongoose.Types.ObjectId | string;
}

export interface RotationResult {
  success: boolean;
  status: "rotated" | "reuse_detected" | "session_revoked" | "token_expired" | "not_found" | "context_mismatch";
  family?: ISessionFamily;
}

export class SessionRepository {
  /**
   * Authoritatively verify if a session family is active and valid.
   *
   * Security Invariant:
   * 1. Checks Redis negative cache (fast-path rejection).
   * 2. Cache miss is NEVER proof of validity; queries MongoDB's primary replica authoritatively.
   * 3. Requires revokedAt === null AND expiresAt > now.
   */
  async verifySessionFamily(
    familyId: string,
    expectedContext?: SessionContext
  ): Promise<SessionVerificationResult> {
    // Fast-path: Check Redis negative cache
    const isRevokedInRedis = await isFamilyRevokedInRedis(familyId);
    if (isRevokedInRedis) {
      return { isValid: false, reason: "revoked_in_cache" };
    }

    // Authoritative check against MongoDB replica set primary
    const family = await SessionFamily.findOne<ISessionFamily>({
      familyId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .read("primary")
      .exec();

    if (!family) {
      return { isValid: false, reason: "revoked_or_expired" };
    }

    if (expectedContext && family.context !== expectedContext) {
      return { isValid: false, reason: "context_mismatch" };
    }

    return { isValid: true, family };
  }

  /**
   * Create an initial login session family and its first single-use refresh token.
   */
  async createInitialSession(params: CreateSessionParams): Promise<{ family: ISessionFamily; token: IRefreshToken }> {
    const family = await SessionFamily.create({
      familyId: params.familyId,
      userId: params.userId,
      context: params.context,
      revokedAt: null,
      revokedReason: null,
      expiresAt: params.expiresAt,
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
    });

    const token = await RefreshToken.create({
      tokenHash: params.tokenHash,
      familyId: params.familyId,
      consumedAt: null,
      expiresAt: params.expiresAt,
    });

    return { family, token };
  }

  /**
   * Atomically rotate a single-use refresh token inside a MongoDB transaction.
   *
   * Invariants:
   * 1. Coordinated through the SessionFamily document.
   * 2. Fails if the family was revoked or expired concurrently.
   * 3. Verifies context and user relationships atomically inside the transaction.
   * 4. Consumes the old token and creates the replacement token atomically.
   */
  async rotateRefreshToken(params: RotationParams): Promise<RotationResult> {
    const session: ClientSession = await mongoose.startSession();

    try {
      let result: RotationResult = { success: false, status: "not_found" };

      await session.withTransaction(
        async () => {
          // 1. Lock and assert active, unexpired SessionFamily with matching context and ownership
          const familyQuery: any = {
            familyId: params.familyId,
            revokedAt: null,
            expiresAt: { $gt: new Date() },
          };
          if (params.expectedContext) {
            familyQuery.context = params.expectedContext;
          }
          if (params.expectedUserId) {
            familyQuery.userId = params.expectedUserId;
          }

          const family = await SessionFamily.findOneAndUpdate(
            familyQuery,
            {
              $set: { expiresAt: params.newExpiresAt },
            },
            { session, new: true }
          );

          if (!family) {
            // Check if family exists under different context or was revoked
            const anyFamily = await SessionFamily.findOne({ familyId: params.familyId }).session(session);
            if (anyFamily && params.expectedContext && anyFamily.context !== params.expectedContext) {
              result = { success: false, status: "context_mismatch" };
            } else {
              result = { success: false, status: "session_revoked" };
            }
            await session.abortTransaction();
            return;
          }

          // 2. Atomically consume old single-use token
          const oldToken = await RefreshToken.findOneAndUpdate(
            {
              tokenHash: params.incomingTokenHash,
              familyId: params.familyId,
              consumedAt: null,
              expiresAt: { $gt: new Date() },
            },
            {
              $set: {
                consumedAt: new Date(),
                replacedByHash: params.newGeneratedTokenHash,
              },
            },
            { session, new: false }
          );

          if (!oldToken) {
            // Check why token was not found
            const staleToken = await RefreshToken.findOne({
              tokenHash: params.incomingTokenHash,
            }).session(session);

            if (staleToken && staleToken.consumedAt !== null) {
              result = { success: false, status: "reuse_detected" };
            } else if (staleToken && staleToken.expiresAt <= new Date()) {
              result = { success: false, status: "token_expired" };
            } else {
              result = { success: false, status: "not_found" };
            }

            await session.abortTransaction();
            return;
          }

          // 3. Insert new single-use token in the family
          await RefreshToken.create(
            [
              {
                tokenHash: params.newGeneratedTokenHash,
                familyId: params.familyId,
                consumedAt: null,
                expiresAt: params.newExpiresAt,
              },
            ],
            { session }
          );

          result = { success: true, status: "rotated", family };
        },
        {
          readPreference: "primary",
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority", j: true },
        }
      );

      // If reuse was detected, execute family revocation outside the aborted transaction
      if (result.status === "reuse_detected") {
        await this.revokeSessionFamily(params.familyId, "reuse_detected");
      }

      return result;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Revoke an entire session family (Logout, Reuse Detection, Admin Ban).
   * Atomically updates MongoDB and registers the negative rejection cache in Redis.
   */
  async revokeSessionFamily(familyId: string, reason: FamilyRevocationReason): Promise<boolean> {
    const updated = await SessionFamily.findOneAndUpdate(
      { familyId, revokedAt: null },
      {
        $set: {
          revokedAt: new Date(),
          revokedReason: reason,
        },
      },
      { new: true }
    );

    if (updated) {
      logger.info({ familyId, reason }, "SessionFamily revoked successfully in MongoDB");
      // Best-effort negative cache registration in Redis
      try {
        await markFamilyRevokedInRedis(familyId, 900);
      } catch (redisErr) {
        logger.warn(
          { familyId, redisErr },
          "Redis negative cache write failed; MongoDB authoritative revocation succeeded"
        );
      }
      return true;
    }

    return false;
  }

  /**
   * Revoke all active session families for a given user (Password Reset, Account Ban).
   * Atomically marks all active sessions as revoked in MongoDB and registers negative cache in Redis.
   */
  async revokeAllUserSessions(
    userId: mongoose.Types.ObjectId | string,
    reason: FamilyRevocationReason
  ): Promise<number> {
    const userObjectId = typeof userId === "string" ? new mongoose.Types.ObjectId(userId) : userId;
    const activeFamilies = await SessionFamily.find({ userId: userObjectId, revokedAt: null })
      .select("familyId")
      .exec();

    if (activeFamilies.length === 0) {
      return 0;
    }

    await SessionFamily.updateMany(
      { userId: userObjectId, revokedAt: null },
      {
        $set: {
          revokedAt: new Date(),
          revokedReason: reason,
        },
      }
    );

    logger.info(
      { userId: userObjectId.toString(), count: activeFamilies.length, reason },
      "All active user SessionFamilies revoked successfully in MongoDB"
    );

    for (const f of activeFamilies) {
      try {
        await markFamilyRevokedInRedis(f.familyId, 900);
      } catch (redisErr) {
        logger.warn(
          { familyId: f.familyId, redisErr },
          "Redis negative cache registration failed during bulk session revocation"
        );
      }
    }

    return activeFamilies.length;
  }
}

