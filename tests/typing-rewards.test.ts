import { describe, it, expect } from "vitest";
import {
  calculateTypingPoints,
  UpdateRewardConfigSchema,
  RewardRules,
} from "@skillhill/contracts";

describe("Typing Rewards Point Engine & Tier Validation Tests", () => {
  const defaultRules: RewardRules = {
    minAccuracy: 85,
    minDurationSeconds: 15,
    maxPointsPerAttempt: 50,
    maxPointsPerDay: 200,
    pointsMultiplier: 1,
    tiers: [
      { points: 100, amountPaise: 1000, isActive: true, label: "₹10" },
      { points: 250, amountPaise: 2500, isActive: true, label: "₹25" },
      { points: 500, amountPaise: 5000, isActive: true, label: "₹50" },
    ],
  };

  it("calculates base points as floor(netWpm * accuracy / 100)", () => {
    // 60 Net WPM with 95% accuracy -> floor(60 * 0.95) = floor(57) = 57 -> capped at maxPointsPerAttempt (50)
    const result = calculateTypingPoints({
      netWpm: 40,
      accuracy: 90,
      durationSeconds: 30,
      rules: defaultRules,
      dailyPointsRemaining: 200,
    });

    expect(result.isEligible).toBe(true);
    // floor(40 * 0.9) = 36 points
    expect(result.pointsAwarded).toBe(36);
  });

  it("strictly enforces minDurationSeconds threshold (rejects 14s when 15s required)", () => {
    const result = calculateTypingPoints({
      netWpm: 80,
      accuracy: 100,
      durationSeconds: 14,
      rules: defaultRules,
      dailyPointsRemaining: 200,
    });

    expect(result.isEligible).toBe(false);
    expect(result.pointsAwarded).toBe(0);
    expect(result.reason).toContain("duration (14s) below minimum");
  });

  it("strictly enforces minAccuracy threshold (rejects 84% when 85% required)", () => {
    const result = calculateTypingPoints({
      netWpm: 80,
      accuracy: 84.9,
      durationSeconds: 30,
      rules: defaultRules,
      dailyPointsRemaining: 200,
    });

    expect(result.isEligible).toBe(false);
    expect(result.pointsAwarded).toBe(0);
    expect(result.reason).toContain("Accuracy (84.9%) below minimum");
  });

  it("enforces maxPointsPerAttempt cap even on very high speed typing", () => {
    const result = calculateTypingPoints({
      netWpm: 150,
      accuracy: 100,
      durationSeconds: 60,
      rules: defaultRules,
      dailyPointsRemaining: 200,
    });

    expect(result.isEligible).toBe(true);
    // 150 points would be earned, but capped to 50
    expect(result.pointsAwarded).toBe(50);
  });

  it("enforces remaining daily cap when remaining allowance is less than attempt points", () => {
    const result = calculateTypingPoints({
      netWpm: 50,
      accuracy: 100,
      durationSeconds: 60,
      rules: defaultRules,
      dailyPointsRemaining: 15, // Only 15 points left today
    });

    expect(result.isEligible).toBe(true);
    // Attempt earned 50, but dailyRemaining is 15
    expect(result.pointsAwarded).toBe(15);
  });

  it("rejects when daily allowance is 0", () => {
    const result = calculateTypingPoints({
      netWpm: 75,
      accuracy: 98,
      durationSeconds: 60,
      rules: defaultRules,
      dailyPointsRemaining: 0,
    });

    expect(result.isEligible).toBe(false);
    expect(result.pointsAwarded).toBe(0);
    expect(result.reason).toContain("Daily reward points cap reached");
  });

  it("schema validation rejects duplicate point thresholds among active tiers", () => {
    const duplicateTiers = {
      ...defaultRules,
      tiers: [
        { points: 100, amountPaise: 1000, isActive: true },
        { points: 100, amountPaise: 1500, isActive: true }, // duplicate 100
      ],
    };

    const parse = UpdateRewardConfigSchema.safeParse(duplicateTiers);
    expect(parse.success).toBe(false);
    if (!parse.success) {
      expect(parse.error.errors[0].message).toContain("unique point thresholds");
    }
  });

  it("schema validation enforces monotonicity (higher points must give higher or equal rupees)", () => {
    const nonMonotonicTiers = {
      ...defaultRules,
      tiers: [
        { points: 100, amountPaise: 2500, isActive: true },
        { points: 250, amountPaise: 1000, isActive: true }, // 250 pts gives LESS than 100 pts!
      ],
    };

    const parse = UpdateRewardConfigSchema.safeParse(nonMonotonicTiers);
    expect(parse.success).toBe(false);
    if (!parse.success) {
      expect(parse.error.errors[0].message).toContain("monotonic");
    }
  });
});
