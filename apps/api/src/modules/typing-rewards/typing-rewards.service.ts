import mongoose, { Types } from "mongoose";
import crypto from "crypto";
import {
  calculateTypingMetrics,
  calculateTypingPoints,
  getRandomPassage,
  getPassageById,
  TypingDuration,
  TypingCategory,
  RewardConfigDto,
  UpdateRewardConfigInput,
  TypingChallengeDto,
  VerifyChallengeInput,
  VerifyChallengeResultDto,
  UserRewardSummaryDto,
  RedemptionRequestDto,
  RewardLedgerEntryDto,
  ReviewRedemptionInput,
} from "@skillhill/contracts";
import { RewardConfig, getOrSeedActiveConfig } from "./models/reward-config.model.js";
import { TypingChallenge } from "./models/typing-challenge.model.js";
import { UserRewardBalance } from "./models/user-reward-balance.model.js";
import { RewardLedgerEntry } from "./models/reward-ledger-entry.model.js";
import { RedemptionRequest } from "./models/redemption-request.model.js";
import { TypingAttempt } from "../typing-test/models/typing-attempt.model.js";
import { AdminAuditLog } from "../admin/models/audit-log.model.js";
import { BadRequestError, NotFoundError } from "../../middleware/error-handler.js";
import { logger } from "../../infrastructure/logger.js";

export class TypingRewardsService {
  /**
   * Issue a tamper-proof typing challenge with server-managed passage and expiration.
   */
  async issueChallenge(
    userId?: string,
    category: TypingCategory = "programming",
    durationSeconds: TypingDuration = 60
  ): Promise<TypingChallengeDto> {
    const passage = getRandomPassage(category);
    const challengeId = `ch_${crypto.randomBytes(16).toString("hex")}`;
    const issuedAt = new Date();
    // Expiration: duration + 10 minutes grace window for read/preparation
    const expiresAt = new Date(issuedAt.getTime() + (durationSeconds + 600) * 1000);

    const challenge = await TypingChallenge.create({
      challengeId,
      userId: userId ? new Types.ObjectId(userId) : undefined,
      passageId: passage.id,
      passageCategory: passage.category,
      passageTitle: passage.title,
      text: passage.text,
      durationSeconds,
      status: "issued",
      issuedAt,
      expiresAt,
    });

    return {
      challengeId: challenge.challengeId,
      passageId: challenge.passageId,
      passageTitle: challenge.passageTitle,
      passageCategory: challenge.passageCategory as TypingCategory,
      text: challenge.text,
      durationSeconds: challenge.durationSeconds as TypingDuration,
      issuedAt: challenge.issuedAt.toISOString(),
      expiresAt: challenge.expiresAt.toISOString(),
    };
  }

  /**
   * Verify challenge completion, compute deterministic score server-side,
   * enforce eligibility rules, and credit reward points atomically.
   */
  async verifyChallenge(
    userId: string | undefined,
    input: VerifyChallengeInput
  ): Promise<VerifyChallengeResultDto> {
    const { challengeId, typedText, clientElapsedSeconds } = input;

    // 1. Atomically claim and mark the challenge as completed to prevent replay or concurrent duplication
    const challenge = await TypingChallenge.findOneAndUpdate(
      {
        challengeId,
        status: "issued",
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          status: "completed",
          completedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!challenge) {
      throw new BadRequestError(
        "Invalid, expired, or already completed challenge. Please request a new test challenge."
      );
    }

    // Verify ownership if challenge was issued to an authenticated user
    if (challenge.userId && userId && challenge.userId.toString() !== userId) {
      throw new BadRequestError("Challenge ownership mismatch. This challenge was issued to another user.");
    }

    // 2. Authoritative server-side metrics calculation from challenge.text and typedText
    const targetText = challenge.text;
    const totalCharsTyped = typedText.length;
    let correctChars = 0;
    let uncorrectedErrors = 0;

    for (let i = 0; i < totalCharsTyped; i++) {
      if (i < targetText.length && typedText[i] === targetText[i]) {
        correctChars++;
      } else {
        uncorrectedErrors++;
      }
    }

    // Calculate deterministic typing metrics
    const metrics = calculateTypingMetrics({
      totalCharsTyped,
      correctChars,
      uncorrectedErrors,
      elapsedSeconds: Math.min(clientElapsedSeconds, challenge.durationSeconds + 5),
      passageLength: targetText.length,
      durationSeconds: challenge.durationSeconds as TypingDuration,
    });

    // 3. Load active reward configuration
    const activeConfig = await getOrSeedActiveConfig();

    let pointsAwarded = 0;
    let isEligible = false;
    let eligibilityReason: string | undefined = undefined;
    let currentBalance: number | undefined = undefined;
    let estimatedRupees: number | undefined = undefined;

    // 4. Reward point calculation and atomic ledger crediting (authenticated users only)
    if (userId) {
      const userObjectId = new Types.ObjectId(userId);

      // Check daily points earned today
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);

      const todayLedgerAgg = await RewardLedgerEntry.aggregate([
        {
          $match: {
            userId: userObjectId,
            type: "earn_typing",
            createdAt: { $gte: todayStart },
          },
        },
        {
          $group: {
            _id: null,
            totalEarned: { $sum: "$pointsDelta" },
          },
        },
      ]);

      const pointsEarnedToday = todayLedgerAgg.length > 0 ? todayLedgerAgg[0].totalEarned : 0;
      const dailyPointsRemaining = Math.max(0, activeConfig.maxPointsPerDay - pointsEarnedToday);

      // Evaluate eligibility and point score
      const pointResult = calculateTypingPoints({
        netWpm: metrics.netWpm,
        accuracy: metrics.accuracy,
        durationSeconds: challenge.durationSeconds,
        rules: {
          minAccuracy: activeConfig.minAccuracy,
          minDurationSeconds: activeConfig.minDurationSeconds,
          maxPointsPerAttempt: activeConfig.maxPointsPerAttempt,
          pointsMultiplier: activeConfig.pointsMultiplier,
        },
        dailyPointsRemaining,
      });

      pointsAwarded = pointResult.pointsAwarded;
      isEligible = pointResult.isEligible;
      eligibilityReason = pointResult.reason;

      // 5. Credit points atomically to UserRewardBalance and record immutable RewardLedgerEntry
      if (pointsAwarded > 0) {
        const idempotencyKey = `earn_typing_${challenge.challengeId}`;

        // Atomic document update
        const updatedBalance = await UserRewardBalance.findOneAndUpdate(
          { userId: userObjectId },
          {
            $inc: {
              availablePoints: pointsAwarded,
              totalEarnedPoints: pointsAwarded,
            },
            $set: { lastEarnedAt: new Date() },
          },
          { upsert: true, new: true }
        );

        currentBalance = updatedBalance.availablePoints;

        // Record immutable ledger transaction
        await RewardLedgerEntry.create({
          userId: userObjectId,
          type: "earn_typing",
          pointsDelta: pointsAwarded,
          balanceAfter: updatedBalance.availablePoints,
          ruleVersion: activeConfig.version,
          referenceId: challenge.challengeId,
          idempotencyKey,
          description: `Earned ${pointsAwarded} points from typing test (${metrics.netWpm} WPM, ${metrics.accuracy}% accuracy)`,
          metadata: {
            wpm: metrics.netWpm,
            accuracy: metrics.accuracy,
            durationSeconds: challenge.durationSeconds,
          },
        });
      } else {
        const balanceDoc = await UserRewardBalance.findOne({ userId: userObjectId });
        currentBalance = balanceDoc ? balanceDoc.availablePoints : 0;
      }

      // Estimate rupee equivalent
      estimatedRupees = this.calculateEstimatedRupees(currentBalance ?? 0, activeConfig);
    }

    // 6. Persist authoritative TypingAttempt linked to challenge
    const attempt = await TypingAttempt.create({
      userId: userId ? new Types.ObjectId(userId) : new Types.ObjectId("000000000000000000000000"),
      wpm: metrics.netWpm,
      grossWpm: metrics.grossWpm,
      accuracy: metrics.accuracy,
      durationSeconds: challenge.durationSeconds,
      elapsedSeconds: metrics.elapsedSeconds,
      correctChars: metrics.correctChars,
      incorrectChars: metrics.incorrectChars,
      totalChars: metrics.totalChars,
      passageCategory: challenge.passageCategory,
      passageTitle: challenge.passageTitle,
      completed: typedText.length >= targetText.length,
      challengeId: challenge.challengeId,
      pointsAwarded,
      ruleVersion: activeConfig.version,
    });

    // Link attempt back to challenge
    await TypingChallenge.updateOne(
      { _id: challenge._id },
      { $set: { attemptId: attempt._id } }
    );

    return {
      attempt: {
        id: attempt._id.toString(),
        userId: userId || "guest",
        wpm: attempt.wpm,
        grossWpm: attempt.grossWpm,
        accuracy: attempt.accuracy,
        durationSeconds: attempt.durationSeconds,
        elapsedSeconds: attempt.elapsedSeconds,
        correctChars: attempt.correctChars,
        incorrectChars: attempt.incorrectChars,
        totalChars: attempt.totalChars,
        passageCategory: attempt.passageCategory,
        passageTitle: attempt.passageTitle,
        completed: attempt.completed,
        createdAt: attempt.createdAt.toISOString(),
      },
      pointsAwarded,
      isEligible,
      eligibilityReason,
      ruleVersion: activeConfig.version,
      currentBalance,
      estimatedRupees,
    };
  }

  /**
   * Get authenticated user's points balance, estimated rupee value, active tiers, and daily limits.
   */
  async getUserRewardSummary(userId: string): Promise<UserRewardSummaryDto> {
    const userObjectId = new Types.ObjectId(userId);
    const activeConfig = await getOrSeedActiveConfig();

    let balance = await UserRewardBalance.findOne({ userId: userObjectId });
    if (!balance) {
      balance = await UserRewardBalance.create({
        userId: userObjectId,
        availablePoints: 0,
        totalEarnedPoints: 0,
        totalRedeemedPoints: 0,
      });
    }

    // Compute today's points earned
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const [todayAgg, attemptsCount] = await Promise.all([
      RewardLedgerEntry.aggregate([
        {
          $match: {
            userId: userObjectId,
            type: "earn_typing",
            createdAt: { $gte: todayStart },
          },
        },
        {
          $group: {
            _id: null,
            totalEarned: { $sum: "$pointsDelta" },
          },
        },
      ]),
      TypingAttempt.countDocuments({
        userId: userObjectId,
        createdAt: { $gte: todayStart },
      }),
    ]);

    const pointsEarnedToday = todayAgg.length > 0 ? todayAgg[0].totalEarned : 0;
    const dailyRemaining = Math.max(0, activeConfig.maxPointsPerDay - pointsEarnedToday);

    const activeTiers = activeConfig.tiers
      .filter((t) => t.isActive)
      .map((t) => ({
        points: t.points,
        amountPaise: t.amountPaise,
        rupees: t.amountPaise / 100,
        isActive: t.isActive,
        label: t.label,
        canRedeem: balance!.availablePoints >= t.points,
      }))
      .sort((a, b) => a.points - b.points);

    const estimatedRupees = this.calculateEstimatedRupees(balance.availablePoints, activeConfig);

    return {
      availablePoints: balance.availablePoints,
      totalEarnedPoints: balance.totalEarnedPoints,
      totalRedeemedPoints: balance.totalRedeemedPoints,
      estimatedRupees,
      activeTiers,
      pointsEarnedToday,
      dailyCap: activeConfig.maxPointsPerDay,
      dailyRemaining,
      attemptsTodayCount: attemptsCount,
      ruleVersion: activeConfig.version,
    };
  }

  /**
   * Atomically redeem reward points for a rupee payout request.
   */
  async redeemPoints(
    userId: string,
    userEmail: string,
    username: string,
    tierPoints: number
  ): Promise<RedemptionRequestDto> {
    const userObjectId = new Types.ObjectId(userId);
    const activeConfig = await getOrSeedActiveConfig();

    // Verify tier exists and is active
    const matchingTier = activeConfig.tiers.find(
      (t) => t.isActive && t.points === tierPoints
    );

    if (!matchingTier) {
      throw new BadRequestError(
        `No active redemption tier found for ${tierPoints} points. Please select an active tier.`
      );
    }

    // 1. Atomic debit from UserRewardBalance ensuring availablePoints >= tier.points
    const updatedBalance = await UserRewardBalance.findOneAndUpdate(
      {
        userId: userObjectId,
        availablePoints: { $gte: matchingTier.points },
      },
      {
        $inc: {
          availablePoints: -matchingTier.points,
          totalRedeemedPoints: matchingTier.points,
        },
      },
      { new: true }
    );

    if (!updatedBalance) {
      throw new BadRequestError(
        `Insufficient available points. You need at least ${matchingTier.points} points to claim this reward.`
      );
    }

    // 2. Create RedemptionRequest
    const redemption = await RedemptionRequest.create({
      userId: userObjectId,
      userEmail,
      username,
      points: matchingTier.points,
      amountPaise: matchingTier.amountPaise,
      status: "pending",
      ruleVersion: activeConfig.version,
      adminNotes: "Payout processing locked (PAYMENT_ENABLED=false)",
    });

    // 3. Append immutable ledger transaction
    await RewardLedgerEntry.create({
      userId: userObjectId,
      type: "redeem_request",
      pointsDelta: -matchingTier.points,
      balanceAfter: updatedBalance.availablePoints,
      ruleVersion: activeConfig.version,
      referenceId: redemption._id.toString(),
      idempotencyKey: `redeem_${redemption._id.toString()}`,
      description: `Redeemed ${matchingTier.points} points for ₹${matchingTier.amountPaise / 100} reward`,
    });

    logger.info(
      { userId, points: matchingTier.points, amountPaise: matchingTier.amountPaise, redemptionId: redemption._id },
      "Reward redemption request created"
    );

    return {
      id: redemption._id.toString(),
      userId: redemption.userId.toString(),
      userEmail: redemption.userEmail,
      username: redemption.username,
      points: redemption.points,
      amountPaise: redemption.amountPaise,
      amountRupees: redemption.amountPaise / 100,
      status: redemption.status,
      ruleVersion: redemption.ruleVersion,
      createdAt: redemption.createdAt.toISOString(),
      adminNotes: redemption.adminNotes,
    };
  }

  /**
   * Retrieve paginated redemption history for the authenticated user.
   */
  async getUserRedemptions(
    userId: string,
    page = 1,
    limit = 10
  ): Promise<{ data: RedemptionRequestDto[]; total: number; totalPages: number }> {
    const userObjectId = new Types.ObjectId(userId);
    const safeLimit = Math.max(1, Math.min(50, limit));
    const skip = (Math.max(1, page) - 1) * safeLimit;

    const [items, total] = await Promise.all([
      RedemptionRequest.find({ userId: userObjectId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .exec(),
      RedemptionRequest.countDocuments({ userId: userObjectId }),
    ]);

    const data: RedemptionRequestDto[] = items.map((r) => ({
      id: r._id.toString(),
      userId: r.userId.toString(),
      userEmail: r.userEmail,
      username: r.username,
      points: r.points,
      amountPaise: r.amountPaise,
      amountRupees: r.amountPaise / 100,
      status: r.status,
      ruleVersion: r.ruleVersion,
      rejectionReason: r.rejectionReason,
      payoutReference: r.payoutReference,
      adminNotes: r.adminNotes,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt?.toISOString(),
      reviewedByEmail: r.reviewedByEmail,
    }));

    return {
      data,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    };
  }

  /**
   * Retrieve paginated immutable ledger history for the authenticated user.
   */
  async getUserLedger(
    userId: string,
    page = 1,
    limit = 20
  ): Promise<{ data: RewardLedgerEntryDto[]; total: number; totalPages: number }> {
    const userObjectId = new Types.ObjectId(userId);
    const safeLimit = Math.max(1, Math.min(50, limit));
    const skip = (Math.max(1, page) - 1) * safeLimit;

    const [items, total] = await Promise.all([
      RewardLedgerEntry.find({ userId: userObjectId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .exec(),
      RewardLedgerEntry.countDocuments({ userId: userObjectId }),
    ]);

    const data: RewardLedgerEntryDto[] = items.map((e) => ({
      id: e._id.toString(),
      userId: e.userId.toString(),
      type: e.type,
      pointsDelta: e.pointsDelta,
      balanceAfter: e.balanceAfter,
      ruleVersion: e.ruleVersion,
      referenceId: e.referenceId,
      description: e.description,
      createdAt: e.createdAt.toISOString(),
    }));

    return {
      data,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    };
  }

  // ==========================================
  // Administrator Operations
  // ==========================================

  /**
   * Get active reward rules & conversion configuration.
   */
  async getAdminConfig(): Promise<RewardConfigDto> {
    const config = await getOrSeedActiveConfig();
    return this.mapConfigToDto(config);
  }

  /**
   * Save a new versioned reward configuration with audit logging.
   */
  async updateAdminConfig(
    adminId: string,
    adminEmail: string,
    input: UpdateRewardConfigInput,
    changeReason?: string,
    ip?: string
  ): Promise<RewardConfigDto> {
    const latest = await getOrSeedActiveConfig();
    const newVersion = latest.version + 1;

    const newConfig = await RewardConfig.create({
      version: newVersion,
      minAccuracy: input.minAccuracy,
      minDurationSeconds: input.minDurationSeconds,
      maxPointsPerAttempt: input.maxPointsPerAttempt,
      maxPointsPerDay: input.maxPointsPerDay,
      pointsMultiplier: input.pointsMultiplier,
      tiers: input.tiers,
      effectiveAt: new Date(),
      updatedBy: new Types.ObjectId(adminId),
      updatedByEmail: adminEmail,
      changeReason: changeReason || "Admin updated typing reward conversion rules",
    });

    // Record administrative audit trail
    await AdminAuditLog.create({
      adminId: new Types.ObjectId(adminId),
      adminEmail,
      action: "update_reward_config",
      targetType: "system",
      targetId: newConfig._id.toString(),
      metadata: {
        newVersion,
        tiersCount: input.tiers.length,
        changeReason,
      },
      ip,
    });

    logger.info(
      { adminEmail, version: newVersion, tiersCount: input.tiers.length },
      "New reward configuration version published"
    );

    return this.mapConfigToDto(newConfig);
  }

  /**
   * List paginated redemption requests across all users with status filtering.
   */
  async listAdminRedemptions(query: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: RedemptionRequestDto[]; total: number; totalPages: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(50, query.limit || 15));
    const filter: Record<string, any> = {};

    if (query.status && ["pending", "approved", "rejected", "paid"].includes(query.status)) {
      filter.status = query.status;
    }

    const [items, total] = await Promise.all([
      RedemptionRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      RedemptionRequest.countDocuments(filter),
    ]);

    const data: RedemptionRequestDto[] = items.map((r) => ({
      id: r._id.toString(),
      userId: r.userId.toString(),
      userEmail: r.userEmail,
      username: r.username,
      points: r.points,
      amountPaise: r.amountPaise,
      amountRupees: r.amountPaise / 100,
      status: r.status,
      ruleVersion: r.ruleVersion,
      rejectionReason: r.rejectionReason,
      payoutReference: r.payoutReference,
      adminNotes: r.adminNotes,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt?.toISOString(),
      reviewedByEmail: r.reviewedByEmail,
    }));

    return {
      data,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Review a pending redemption request: approve, reject (with automatic point refund),
   * or record a manual external payout reference.
   */
  async reviewAdminRedemption(
    adminId: string,
    adminEmail: string,
    redemptionId: string,
    input: ReviewRedemptionInput,
    ip?: string
  ): Promise<RedemptionRequestDto> {
    const redemption = await RedemptionRequest.findById(redemptionId);
    if (!redemption) {
      throw new NotFoundError("Redemption request not found");
    }

    const adminObjectId = new Types.ObjectId(adminId);
    const now = new Date();

    if (input.action === "approve") {
      if (redemption.status !== "pending") {
        throw new BadRequestError(`Cannot approve request in status '${redemption.status}'`);
      }
      redemption.status = "approved";
      redemption.reviewedBy = adminObjectId;
      redemption.reviewedByEmail = adminEmail;
      redemption.reviewedAt = now;
      if (input.adminNotes) redemption.adminNotes = input.adminNotes;
      await redemption.save();
    } else if (input.action === "reject") {
      if (redemption.status !== "pending") {
        throw new BadRequestError(`Cannot reject request in status '${redemption.status}'`);
      }
      redemption.status = "rejected";
      redemption.rejectionReason = input.rejectionReason;
      redemption.reviewedBy = adminObjectId;
      redemption.reviewedByEmail = adminEmail;
      redemption.reviewedAt = now;
      if (input.adminNotes) redemption.adminNotes = input.adminNotes;
      await redemption.save();

      // Atomically restore points back to user's balance
      const restoredBalance = await UserRewardBalance.findOneAndUpdate(
        { userId: redemption.userId },
        {
          $inc: {
            availablePoints: redemption.points,
            totalRedeemedPoints: -redemption.points,
          },
        },
        { new: true }
      );

      // Add compensating transaction to ledger
      await RewardLedgerEntry.create({
        userId: redemption.userId,
        type: "redeem_refund",
        pointsDelta: redemption.points,
        balanceAfter: restoredBalance ? restoredBalance.availablePoints : redemption.points,
        ruleVersion: redemption.ruleVersion,
        referenceId: redemption._id.toString(),
        description: `Refund for rejected redemption: ${input.rejectionReason}`,
      });
    } else if (input.action === "record_payout") {
      if (!["pending", "approved"].includes(redemption.status)) {
        throw new BadRequestError(`Cannot record payout for request in status '${redemption.status}'`);
      }
      redemption.status = "paid";
      redemption.payoutReference = input.payoutReference;
      redemption.reviewedBy = adminObjectId;
      redemption.reviewedByEmail = adminEmail;
      redemption.reviewedAt = now;
      redemption.adminNotes = input.adminNotes || "Manual external transfer recorded (PAYMENT_ENABLED=false)";
      await redemption.save();
    }

    // Record in staff audit log
    await AdminAuditLog.create({
      adminId: adminObjectId,
      adminEmail,
      action: `redemption_${input.action}`,
      targetType: "user",
      targetId: redemption.userId.toString(),
      metadata: {
        redemptionId: redemption._id.toString(),
        points: redemption.points,
        amountPaise: redemption.amountPaise,
        action: input.action,
        rejectionReason: input.rejectionReason,
        payoutReference: input.payoutReference,
      },
      ip,
    });

    return {
      id: redemption._id.toString(),
      userId: redemption.userId.toString(),
      userEmail: redemption.userEmail,
      username: redemption.username,
      points: redemption.points,
      amountPaise: redemption.amountPaise,
      amountRupees: redemption.amountPaise / 100,
      status: redemption.status,
      ruleVersion: redemption.ruleVersion,
      rejectionReason: redemption.rejectionReason,
      payoutReference: redemption.payoutReference,
      adminNotes: redemption.adminNotes,
      createdAt: redemption.createdAt.toISOString(),
      reviewedAt: redemption.reviewedAt?.toISOString(),
      reviewedByEmail: redemption.reviewedByEmail,
    };
  }

  /**
   * List paginated reward ledger transactions across all users.
   */
  async listAdminLedger(query: {
    userId?: string;
    type?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: RewardLedgerEntryDto[]; total: number; totalPages: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(50, query.limit || 20));
    const filter: Record<string, any> = {};

    if (query.userId && Types.ObjectId.isValid(query.userId)) {
      filter.userId = new Types.ObjectId(query.userId);
    }
    if (query.type) {
      filter.type = query.type;
    }

    const [items, total] = await Promise.all([
      RewardLedgerEntry.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      RewardLedgerEntry.countDocuments(filter),
    ]);

    const data: RewardLedgerEntryDto[] = items.map((e) => ({
      id: e._id.toString(),
      userId: e.userId.toString(),
      type: e.type,
      pointsDelta: e.pointsDelta,
      balanceAfter: e.balanceAfter,
      ruleVersion: e.ruleVersion,
      referenceId: e.referenceId,
      description: e.description,
      createdAt: e.createdAt.toISOString(),
    }));

    return {
      data,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  // ==========================================
  // Private Helpers
  // ==========================================

  private calculateEstimatedRupees(points: number, config: any): number {
    if (!points || points <= 0) return 0;
    const activeTiers = (config.tiers || []).filter((t: any) => t.isActive);
    if (activeTiers.length === 0) return 0;

    // Use ratio of first tier (e.g. 100 points = 1000 paise -> 10 paise per point = ₹0.10)
    const baseTier = activeTiers.sort((a: any, b: any) => a.points - b.points)[0];
    const paisePerPoint = baseTier.amountPaise / baseTier.points;
    const totalPaise = Math.round(points * paisePerPoint);
    return totalPaise / 100;
  }

  private mapConfigToDto(config: any): RewardConfigDto {
    return {
      version: config.version,
      minAccuracy: config.minAccuracy,
      minDurationSeconds: config.minDurationSeconds,
      maxPointsPerAttempt: config.maxPointsPerAttempt,
      maxPointsPerDay: config.maxPointsPerDay,
      pointsMultiplier: config.pointsMultiplier,
      tiers: (config.tiers || []).map((t: any) => ({
        points: t.points,
        amountPaise: t.amountPaise,
        rupees: t.amountPaise / 100,
        isActive: t.isActive,
        label: t.label,
      })),
      effectiveAt: config.effectiveAt.toISOString(),
      updatedByEmail: config.updatedByEmail,
      updatedAt: (config.createdAt || config.effectiveAt).toISOString(),
    };
  }
}
