import mongoose, { Schema, Document, Types } from "mongoose";

export interface UserRewardBalanceDocument extends Document {
  userId: Types.ObjectId;
  availablePoints: number;
  totalEarnedPoints: number;
  totalRedeemedPoints: number;
  lastEarnedAt?: Date;
  updatedAt: Date;
}

const UserRewardBalanceSchema = new Schema<UserRewardBalanceDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    availablePoints: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    totalEarnedPoints: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    totalRedeemedPoints: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    lastEarnedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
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

export const UserRewardBalance =
  mongoose.models.UserRewardBalance ||
  mongoose.model<UserRewardBalanceDocument>("UserRewardBalance", UserRewardBalanceSchema);
