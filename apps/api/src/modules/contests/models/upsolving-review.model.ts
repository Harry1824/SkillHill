import mongoose, { Document, Schema, Types } from "mongoose";

export interface IUpsolvingReview {
  userId: Types.ObjectId;
  contestId: Types.ObjectId;
  problemId: Types.ObjectId;
  isReviewed: boolean;
  reviewedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UpsolvingReviewDocument = Document<Types.ObjectId, object, IUpsolvingReview> &
  IUpsolvingReview;

const UpsolvingReviewSchema = new Schema<IUpsolvingReview>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    contestId: { type: Schema.Types.ObjectId, ref: "Contest", required: true, index: true },
    problemId: { type: Schema.Types.ObjectId, ref: "Problem", required: true, index: true },
    isReviewed: { type: Boolean, default: true },
    reviewedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

UpsolvingReviewSchema.index({ userId: 1, contestId: 1, problemId: 1 }, { unique: true });

export const UpsolvingReview: mongoose.Model<IUpsolvingReview> =
  (mongoose.models.UpsolvingReview as mongoose.Model<IUpsolvingReview>) ||
  mongoose.model<IUpsolvingReview>("UpsolvingReview", UpsolvingReviewSchema);
