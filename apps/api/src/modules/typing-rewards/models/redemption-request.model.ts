import mongoose, { Schema, Document, Types } from "mongoose";
import type { RedemptionStatus } from "@skillhill/contracts";

export interface RedemptionRequestDocument extends Document {
  userId: Types.ObjectId;
  userEmail: string;
  username: string;
  points: number;
  amountPaise: number;
  status: RedemptionStatus;
  ruleVersion: number;
  rejectionReason?: string;
  payoutReference?: string;
  adminNotes?: string;
  reviewedBy?: Types.ObjectId;
  reviewedByEmail?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RedemptionRequestSchema = new Schema<RedemptionRequestDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    userEmail: {
      type: String,
      required: true,
      index: true,
    },
    username: {
      type: String,
      required: true,
    },
    points: {
      type: Number,
      required: true,
      min: 10,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 100,
    },
    status: {
      type: String,
      required: true,
      enum: ["pending", "approved", "rejected", "paid"],
      default: "pending",
      index: true,
    },
    ruleVersion: {
      type: Number,
      required: true,
      index: true,
    },
    rejectionReason: {
      type: String,
      maxlength: 250,
    },
    payoutReference: {
      type: String,
      maxlength: 100,
    },
    adminNotes: {
      type: String,
      maxlength: 500,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    reviewedByEmail: {
      type: String,
    },
    reviewedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, any>) {
        ret.id = ret._id.toString();
        ret.userId = ret.userId.toString();
        if (ret.reviewedBy) ret.reviewedBy = ret.reviewedBy.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

RedemptionRequestSchema.index({ createdAt: -1 });
RedemptionRequestSchema.index({ userId: 1, createdAt: -1 });

export const RedemptionRequest =
  mongoose.models.RedemptionRequest ||
  mongoose.model<RedemptionRequestDocument>("RedemptionRequest", RedemptionRequestSchema);
