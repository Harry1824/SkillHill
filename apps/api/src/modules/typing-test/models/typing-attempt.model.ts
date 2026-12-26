import mongoose, { Schema, Document, Types } from "mongoose";
import type { TypingDuration, TypingCategory } from "@skillhill/contracts";

export interface TypingAttemptDocument extends Document {
  userId: Types.ObjectId;
  wpm: number;
  grossWpm: number;
  accuracy: number;
  durationSeconds: TypingDuration;
  elapsedSeconds: number;
  correctChars: number;
  incorrectChars: number;
  totalChars: number;
  passageCategory: TypingCategory;
  passageTitle?: string;
  completed: boolean;
  challengeId?: string;
  pointsAwarded?: number;
  ruleVersion?: number;
  createdAt: Date;
}

const TypingAttemptSchema = new Schema<TypingAttemptDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    wpm: {
      type: Number,
      required: true,
      min: 0,
      max: 300,
    },
    grossWpm: {
      type: Number,
      required: true,
      min: 0,
      max: 350,
    },
    accuracy: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    durationSeconds: {
      type: Number,
      required: true,
      enum: [15, 30, 60, 120],
    },
    elapsedSeconds: {
      type: Number,
      required: true,
      min: 0.5,
      max: 300,
    },
    correctChars: {
      type: Number,
      required: true,
      min: 0,
    },
    incorrectChars: {
      type: Number,
      required: true,
      min: 0,
    },
    totalChars: {
      type: Number,
      required: true,
      min: 0,
    },
    passageCategory: {
      type: String,
      required: true,
      enum: ["general", "programming", "literature"],
    },
    passageTitle: {
      type: String,
      maxlength: 100,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    challengeId: {
      type: String,
      index: true,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
    ruleVersion: {
      type: Number,
    },
    createdAt: {
      type: Date,
      default: Date.now,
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

// Compound indexes for user history pagination and personal best lookups
TypingAttemptSchema.index({ userId: 1, createdAt: -1 });
TypingAttemptSchema.index({ userId: 1, wpm: -1 });

export const TypingAttempt = mongoose.model<TypingAttemptDocument>(
  "TypingAttempt",
  TypingAttemptSchema
);
