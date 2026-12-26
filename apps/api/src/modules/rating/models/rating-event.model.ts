import mongoose, { Document, Schema, Types } from "mongoose";
import { DivisionTier } from "@skillhill/contracts";

export interface IRatingEvent {
  userId: Types.ObjectId;
  contestId: Types.ObjectId;
  previousRating: number;
  newRating: number;
  ratingChange: number;
  rank: number;
  performanceScore: number;
  division: DivisionTier;
  algorithmVersion: number;
  calculatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type RatingEventDocument = Document<Types.ObjectId, object, IRatingEvent> & IRatingEvent;

const RatingEventSchema = new Schema<IRatingEvent>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    contestId: { type: Schema.Types.ObjectId, ref: "Contest", required: true, index: true },
    previousRating: { type: Number, required: true },
    newRating: { type: Number, required: true },
    ratingChange: { type: Number, required: true },
    rank: { type: Number, required: true },
    performanceScore: { type: Number, default: 0 },
    division: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced", "Expert", "Elite"],
      required: true,
    },
    algorithmVersion: { type: Number, default: 1 },
    calculatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Idempotency: guarantees one rating event per user per contest
RatingEventSchema.index({ userId: 1, contestId: 1 }, { unique: true });
RatingEventSchema.index({ userId: 1, calculatedAt: -1 });
RatingEventSchema.index({ contestId: 1, rank: 1 });

export const RatingEvent: mongoose.Model<IRatingEvent> =
  (mongoose.models.RatingEvent as mongoose.Model<IRatingEvent>) ||
  mongoose.model<IRatingEvent>("RatingEvent", RatingEventSchema);
