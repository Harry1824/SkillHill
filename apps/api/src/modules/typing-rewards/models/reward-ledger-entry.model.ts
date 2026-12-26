import mongoose, { Schema, Document, Types } from "mongoose";
import type { RewardLedgerType } from "@skillhill/contracts";

export interface RewardLedgerEntryDocument extends Document {
  userId: Types.ObjectId;
  type: RewardLedgerType;
  pointsDelta: number;
  balanceAfter: number;
  ruleVersion: number;
  referenceId?: string;
  idempotencyKey?: string;
  description: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

const RewardLedgerEntrySchema = new Schema<RewardLedgerEntryDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: ["earn_typing", "redeem_request", "redeem_refund", "admin_adjustment"],
      index: true,
    },
    pointsDelta: {
      type: Number,
      required: true,
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    ruleVersion: {
      type: Number,
      required: true,
      index: true,
    },
    referenceId: {
      type: String,
      index: true,
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      maxlength: 300,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret: Record<string, any>) {
        ret.id = ret._id.toString();
        ret.userId = ret.userId.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

RewardLedgerEntrySchema.index({ userId: 1, createdAt: -1 });

export const RewardLedgerEntry =
  mongoose.models.RewardLedgerEntry ||
  mongoose.model<RewardLedgerEntryDocument>("RewardLedgerEntry", RewardLedgerEntrySchema);
