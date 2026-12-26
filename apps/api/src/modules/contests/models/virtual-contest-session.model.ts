import mongoose, { Document, Schema, Types } from "mongoose";
import { VirtualContestStatus } from "@skillhill/contracts";

export interface IVirtualProblemStat {
  attempts: number;
  solved: boolean;
  solvedAtMinutes?: number;
  score: number;
}

export interface IVirtualContestSession {
  userId: Types.ObjectId;
  contestId: Types.ObjectId;
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  status: VirtualContestStatus;
  score: number;
  penaltyMinutes: number;
  solvedProblemIds: Types.ObjectId[];
  problemStats: Map<string, IVirtualProblemStat>;
  createdAt: Date;
  updatedAt: Date;
}

export type VirtualContestSessionDocument = Document<Types.ObjectId, object, IVirtualContestSession> &
  IVirtualContestSession;

const VirtualProblemStatSchema = new Schema<IVirtualProblemStat>(
  {
    attempts: { type: Number, default: 0 },
    solved: { type: Boolean, default: false },
    solvedAtMinutes: { type: Number },
    score: { type: Number, default: 0 },
  },
  { _id: false }
);

const VirtualContestSessionSchema = new Schema<IVirtualContestSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    contestId: { type: Schema.Types.ObjectId, ref: "Contest", required: true, index: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    durationMinutes: { type: Number, required: true },
    status: {
      type: String,
      enum: ["running", "completed", "abandoned"],
      default: "running",
      index: true,
    },
    score: { type: Number, default: 0 },
    penaltyMinutes: { type: Number, default: 0 },
    solvedProblemIds: [{ type: Schema.Types.ObjectId, ref: "Problem" }],
    problemStats: {
      type: Map,
      of: VirtualProblemStatSchema,
      default: () => new Map(),
    },
  },
  { timestamps: true }
);

VirtualContestSessionSchema.index({ userId: 1, contestId: 1, status: 1 });
VirtualContestSessionSchema.index({ contestId: 1, score: -1, penaltyMinutes: 1 });

export const VirtualContestSession: mongoose.Model<IVirtualContestSession> =
  (mongoose.models.VirtualContestSession as mongoose.Model<IVirtualContestSession>) ||
  mongoose.model<IVirtualContestSession>("VirtualContestSession", VirtualContestSessionSchema);
