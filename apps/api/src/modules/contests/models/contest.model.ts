import mongoose, { Document, Schema, Types } from "mongoose";
import { ContestStatus } from "@skillhill/contracts";

export interface IContest {
  title: string;
  slug: string;
  description: string;
  rules: string;
  status: ContestStatus;
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  entryFeePaise: number;
  prizePoolPaise: number;
  maxParticipants?: number;
  currentParticipants: number;
  registeredUserIds: Types.ObjectId[];
  problemIds: Types.ObjectId[];
  bannerUrl?: string;
  isPublished: boolean;
  isRated?: boolean;
  isRatingFinalized?: boolean;
  ratingFinalizedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type ContestDocument = Document<Types.ObjectId, object, IContest> & IContest;

const ContestSchema = new Schema<IContest>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true },
    rules: {
      type: String,
      default:
        "1. Strictly no plagiarism or external code sharing.\n2. Submissions evaluated automatically.\n3. Ranking determined by total score and submission penalty time.",
    },
    status: {
      type: String,
      enum: [
        "draft",
        "upcoming",
        "registration_open",
        "live",
        "frozen",
        "ended",
        "settled",
        "cancelled",
      ],
      default: "registration_open",
      index: true,
    },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    durationMinutes: { type: Number, required: true, min: 1 },
    entryFeePaise: { type: Number, default: 0, min: 0 },
    prizePoolPaise: { type: Number, default: 0, min: 0 },
    maxParticipants: { type: Number },
    currentParticipants: { type: Number, default: 0 },
    registeredUserIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    problemIds: [{ type: Schema.Types.ObjectId, ref: "Problem" }],
    bannerUrl: { type: String },
    isPublished: { type: Boolean, default: true },
    isRated: { type: Boolean, default: true },
    isRatingFinalized: { type: Boolean, default: false },
    ratingFinalizedAt: { type: Date },
  },
  { timestamps: true }
);

ContestSchema.index({ status: 1, startTime: 1 });
ContestSchema.index({ registeredUserIds: 1 });

export const Contest: mongoose.Model<IContest> =
  (mongoose.models.Contest as mongoose.Model<IContest>) || mongoose.model<IContest>("Contest", ContestSchema);
