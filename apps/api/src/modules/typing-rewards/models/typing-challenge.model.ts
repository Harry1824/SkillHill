import mongoose, { Schema, Document, Types } from "mongoose";
import type { TypingCategory, TypingDuration } from "@skillhill/contracts";

export type ChallengeStatus = "issued" | "completed" | "expired";

export interface TypingChallengeDocument extends Document {
  challengeId: string;
  userId?: Types.ObjectId;
  passageId: string;
  passageCategory: TypingCategory;
  passageTitle: string;
  text: string;
  durationSeconds: TypingDuration;
  status: ChallengeStatus;
  issuedAt: Date;
  expiresAt: Date;
  completedAt?: Date;
  attemptId?: Types.ObjectId;
}

const TypingChallengeSchema = new Schema<TypingChallengeDocument>(
  {
    challengeId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    passageId: {
      type: String,
      required: true,
    },
    passageCategory: {
      type: String,
      required: true,
      enum: ["general", "programming", "literature"],
    },
    passageTitle: {
      type: String,
      required: true,
      maxlength: 100,
    },
    text: {
      type: String,
      required: true,
    },
    durationSeconds: {
      type: Number,
      required: true,
      enum: [15, 30, 60, 120],
    },
    status: {
      type: String,
      required: true,
      enum: ["issued", "completed", "expired"],
      default: "issued",
      index: true,
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
    },
    attemptId: {
      type: Schema.Types.ObjectId,
      ref: "TypingAttempt",
    },
  },
  {
    timestamps: { createdAt: "issuedAt", updatedAt: false },
    toJSON: {
      transform(_doc, ret: Record<string, any>) {
        ret.id = ret._id.toString();
        if (ret.userId) ret.userId = ret.userId.toString();
        if (ret.attemptId) ret.attemptId = ret.attemptId.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

TypingChallengeSchema.index({ userId: 1, status: 1 });
TypingChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 }); // TTL clean up 1h after expiration

export const TypingChallenge =
  mongoose.models.TypingChallenge ||
  mongoose.model<TypingChallengeDocument>("TypingChallenge", TypingChallengeSchema);
