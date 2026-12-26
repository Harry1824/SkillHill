import { z } from "zod";
import { TypingCategorySchema, TypingDurationSchema, TypingDuration, TypingCategory, TypingAttemptDto } from "./typing-test.js";

// ==========================================
// 1. Reward Tiers & Configuration Schemas
// ==========================================

export const RewardTierSchema = z.object({
  points: z.number().int().min(10, "Tier threshold must be at least 10 points").max(100000, "Tier threshold cannot exceed 100,000 points"),
  amountPaise: z.number().int().min(100, "Reward value must be at least ₹1.00 (100 paise)").max(10000000, "Reward value cannot exceed ₹100,000"),
  isActive: z.boolean().default(true),
  label: z.string().max(100).optional(),
});
export type RewardTier = z.infer<typeof RewardTierSchema>;

export const RewardRulesSchema = z.object({
  minAccuracy: z.number().min(50).max(100).default(85),
  minDurationSeconds: z.number().min(15).max(120).default(15),
  maxPointsPerAttempt: z.number().int().min(1).max(200).default(50),
  maxPointsPerDay: z.number().int().min(1).max(2000).default(200),
  pointsMultiplier: z.number().min(0.1).max(5).default(1),
  tiers: z.array(RewardTierSchema).min(1, "At least one reward tier must be configured"),
});
export type RewardRules = z.infer<typeof RewardRulesSchema>;

export interface RewardTierDto {
  points: number;
  amountPaise: number;
  rupees: number;
  isActive: boolean;
  label?: string;
  canRedeem?: boolean;
}

export interface RewardConfigDto {
  version: number;
  minAccuracy: number;
  minDurationSeconds: number;
  maxPointsPerAttempt: number;
  maxPointsPerDay: number;
  pointsMultiplier: number;
  tiers: RewardTierDto[];
  effectiveAt: string;
  updatedByEmail?: string;
  updatedAt: string;
}

export const UpdateRewardConfigSchema = RewardRulesSchema.refine(
  (data) => {
    // Check for duplicate thresholds among active tiers
    const activePoints = data.tiers.filter((t) => t.isActive).map((t) => t.points);
    const uniquePoints = new Set(activePoints);
    return uniquePoints.size === activePoints.length;
  },
  {
    message: "Active reward tiers must have unique point thresholds",
    path: ["tiers"],
  }
).refine(
  (data) => {
    // Monotonicity check: higher points should give higher or equal rupees
    const sorted = [...data.tiers.filter((t) => t.isActive)].sort((a, b) => a.points - b.points);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].amountPaise < sorted[i - 1].amountPaise) {
        return false;
      }
    }
    return true;
  },
  {
    message: "Active reward tiers must be monotonic: higher point thresholds must award higher or equal rupee values",
    path: ["tiers"],
  }
);
export type UpdateRewardConfigInput = z.infer<typeof UpdateRewardConfigSchema>;

// ==========================================
// 2. Typing Challenge Lifecycle
// ==========================================

export const IssueChallengeSchema = z.object({
  category: TypingCategorySchema.optional().default("programming"),
  durationSeconds: TypingDurationSchema.optional().default(60),
});
export type IssueChallengeInput = z.infer<typeof IssueChallengeSchema>;

export interface TypingChallengeDto {
  challengeId: string;
  passageId: string;
  passageTitle: string;
  passageCategory: TypingCategory;
  text: string;
  durationSeconds: TypingDuration;
  expiresAt: string;
  issuedAt: string;
}

export const VerifyChallengeSchema = z.object({
  challengeId: z.string().min(1, "Challenge ID is required"),
  typedText: z.string(),
  clientElapsedSeconds: z.number().min(0.5).max(300),
});
export type VerifyChallengeInput = z.infer<typeof VerifyChallengeSchema>;

export interface VerifyChallengeResultDto {
  attempt: TypingAttemptDto;
  pointsAwarded: number;
  isEligible: boolean;
  eligibilityReason?: string;
  ruleVersion: number;
  currentBalance?: number;
  estimatedRupees?: number;
}

// ==========================================
// 3. Ledger & Redemption Schemas
// ==========================================

export type RewardLedgerType = "earn_typing" | "redeem_request" | "redeem_refund" | "admin_adjustment";
export type RedemptionStatus = "pending" | "approved" | "rejected" | "paid";

export const RedeemPointsSchema = z.object({
  tierPoints: z.number().int().min(10, "Points to redeem must be at least 10"),
});
export type RedeemPointsInput = z.infer<typeof RedeemPointsSchema>;

export interface UserRewardSummaryDto {
  availablePoints: number;
  totalEarnedPoints: number;
  totalRedeemedPoints: number;
  estimatedRupees: number;
  activeTiers: RewardTierDto[];
  pointsEarnedToday: number;
  dailyCap: number;
  dailyRemaining: number;
  attemptsTodayCount: number;
  ruleVersion: number;
}

export interface RedemptionRequestDto {
  id: string;
  userId: string;
  userEmail?: string;
  username?: string;
  points: number;
  amountPaise: number;
  amountRupees: number;
  status: RedemptionStatus;
  ruleVersion: number;
  rejectionReason?: string;
  payoutReference?: string;
  adminNotes?: string;
  createdAt: string;
  reviewedAt?: string;
  reviewedByEmail?: string;
}

export interface RewardLedgerEntryDto {
  id: string;
  userId: string;
  type: RewardLedgerType;
  pointsDelta: number;
  balanceAfter: number;
  ruleVersion: number;
  referenceId?: string;
  description: string;
  createdAt: string;
}

// Admin Action Schemas
export const ReviewRedemptionSchema = z.object({
  action: z.enum(["approve", "reject", "record_payout"]),
  rejectionReason: z.string().max(250).optional(),
  payoutReference: z.string().max(100).optional(),
  adminNotes: z.string().max(500).optional(),
}).refine(
  (data) => {
    if (data.action === "reject" && (!data.rejectionReason || data.rejectionReason.trim().length === 0)) {
      return false;
    }
    return true;
  },
  {
    message: "A rejection reason must be provided when rejecting a redemption request",
    path: ["rejectionReason"],
  }
).refine(
  (data) => {
    if (data.action === "record_payout" && (!data.payoutReference || data.payoutReference.trim().length === 0)) {
      return false;
    }
    return true;
  },
  {
    message: "An external transaction or payout reference is required when recording a manual payout",
    path: ["payoutReference"],
  }
);
export type ReviewRedemptionInput = z.infer<typeof ReviewRedemptionSchema>;

/**
 * Standard Server-Side Point Calculation Engine
 *
 * Formula:
 * basePoints = floor(netWpm * (accuracy / 100))
 * Points are awarded only if accuracy >= minAccuracy and duration >= minDuration.
 * Capped by per-attempt limit and remaining daily allowance.
 */
export function calculateTypingPoints(params: {
  netWpm: number;
  accuracy: number;
  durationSeconds: number;
  rules: {
    minAccuracy: number;
    minDurationSeconds: number;
    maxPointsPerAttempt: number;
    pointsMultiplier?: number;
  };
  dailyPointsRemaining: number;
}): { pointsAwarded: number; isEligible: boolean; reason?: string } {
  const { netWpm, accuracy, durationSeconds, rules, dailyPointsRemaining } = params;

  if (durationSeconds < rules.minDurationSeconds) {
    return {
      pointsAwarded: 0,
      isEligible: false,
      reason: `Test duration (${durationSeconds}s) below minimum required (${rules.minDurationSeconds}s)`,
    };
  }

  if (accuracy < rules.minAccuracy) {
    return {
      pointsAwarded: 0,
      isEligible: false,
      reason: `Accuracy (${accuracy}%) below minimum qualifying threshold (${rules.minAccuracy}%)`,
    };
  }

  if (dailyPointsRemaining <= 0) {
    return {
      pointsAwarded: 0,
      isEligible: false,
      reason: "Daily reward points cap reached. Try again tomorrow!",
    };
  }

  const multiplier = rules.pointsMultiplier ?? 1;
  const rawPoints = Math.floor(netWpm * (accuracy / 100) * multiplier);
  const cappedAttemptPoints = Math.min(rawPoints, rules.maxPointsPerAttempt);
  const pointsAwarded = Math.max(0, Math.min(cappedAttemptPoints, dailyPointsRemaining));

  if (pointsAwarded === 0) {
    return {
      pointsAwarded: 0,
      isEligible: false,
      reason: "Typing speed yielded 0 points",
    };
  }

  return {
    pointsAwarded,
    isEligible: true,
  };
}
