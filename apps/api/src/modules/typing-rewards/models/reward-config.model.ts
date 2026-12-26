import mongoose, { Schema, Document, Types } from "mongoose";
import type { RewardTier } from "@skillhill/contracts";

export interface RewardConfigDocument extends Document {
  version: number;
  minAccuracy: number;
  minDurationSeconds: number;
  maxPointsPerAttempt: number;
  maxPointsPerDay: number;
  pointsMultiplier: number;
  tiers: RewardTier[];
  effectiveAt: Date;
  updatedBy?: Types.ObjectId;
  updatedByEmail?: string;
  changeReason?: string;
  createdAt: Date;
}

const RewardTierSchema = new Schema(
  {
    points: { type: Number, required: true, min: 10, max: 100000 },
    amountPaise: { type: Number, required: true, min: 100, max: 10000000 },
    isActive: { type: Boolean, default: true },
    label: { type: String, maxlength: 100 },
  },
  { _id: false }
);

const RewardConfigSchema = new Schema<RewardConfigDocument>(
  {
    version: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    minAccuracy: {
      type: Number,
      required: true,
      default: 85,
      min: 50,
      max: 100,
    },
    minDurationSeconds: {
      type: Number,
      required: true,
      default: 15,
      min: 15,
      max: 120,
    },
    maxPointsPerAttempt: {
      type: Number,
      required: true,
      default: 50,
      min: 1,
      max: 200,
    },
    maxPointsPerDay: {
      type: Number,
      required: true,
      default: 200,
      min: 1,
      max: 2000,
    },
    pointsMultiplier: {
      type: Number,
      required: true,
      default: 1,
      min: 0.1,
      max: 5,
    },
    tiers: {
      type: [RewardTierSchema],
      required: true,
      validate: [(val: any[]) => val.length > 0, "At least one tier required"],
    },
    effectiveAt: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    updatedByEmail: {
      type: String,
    },
    changeReason: {
      type: String,
      maxlength: 250,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret: Record<string, any>) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

RewardConfigSchema.index({ version: -1 });

export const RewardConfig =
  mongoose.models.RewardConfig ||
  mongoose.model<RewardConfigDocument>("RewardConfig", RewardConfigSchema);

export const DEFAULT_REWARD_TIERS: RewardTier[] = [
  { points: 100, amountPaise: 1000, isActive: true, label: "Beginner Payout — ₹10" },
  { points: 250, amountPaise: 2500, isActive: true, label: "Skilled Payout — ₹25" },
  { points: 500, amountPaise: 5000, isActive: true, label: "Pro Payout — ₹50" },
];

export async function getOrSeedActiveConfig(): Promise<RewardConfigDocument> {
  const latest = await RewardConfig.findOne().sort({ version: -1 }).exec();
  if (latest) {
    return latest;
  }

  // Seed initial version 1 configuration
  return await RewardConfig.create({
    version: 1,
    minAccuracy: 85,
    minDurationSeconds: 15,
    maxPointsPerAttempt: 50,
    maxPointsPerDay: 200,
    pointsMultiplier: 1,
    tiers: DEFAULT_REWARD_TIERS,
    effectiveAt: new Date(),
    changeReason: "Initial canonical typing reward conversion rules",
  });
}
