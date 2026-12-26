import mongoose, { Document, Schema, Types } from "mongoose";

export interface IStudyPlanEnrollment {
  userId: Types.ObjectId;
  planId: Types.ObjectId;
  planVersion: number;
  status: "active" | "completed" | "archived";
  enrolledAt: Date;
  completedAt?: Date;
  lastActivityAt: Date;
  dailyGoalStreak: number;
  lastGoalDate?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type StudyPlanEnrollmentDocument = Document<Types.ObjectId, object, IStudyPlanEnrollment> &
  IStudyPlanEnrollment;

const StudyPlanEnrollmentSchema = new Schema<IStudyPlanEnrollment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    planId: { type: Schema.Types.ObjectId, ref: "StudyPlan", required: true, index: true },
    planVersion: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ["active", "completed", "archived"],
      default: "active",
      index: true,
    },
    enrolledAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
    lastActivityAt: { type: Date, default: Date.now },
    dailyGoalStreak: { type: Number, default: 0 },
    lastGoalDate: { type: String },
  },
  { timestamps: true }
);

StudyPlanEnrollmentSchema.index({ userId: 1, planId: 1 }, { unique: true });

export const StudyPlanEnrollment: mongoose.Model<IStudyPlanEnrollment> =
  (mongoose.models.StudyPlanEnrollment as mongoose.Model<IStudyPlanEnrollment>) ||
  mongoose.model<IStudyPlanEnrollment>("StudyPlanEnrollment", StudyPlanEnrollmentSchema);
