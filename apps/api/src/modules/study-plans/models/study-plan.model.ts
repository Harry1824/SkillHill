import mongoose, { Document, Schema, Types } from "mongoose";
import { StudyPlanDifficulty } from "@skillhill/contracts";

export interface IStudyPlanSection {
  _id?: Types.ObjectId;
  title: string;
  description: string;
  order: number;
  problemIds: Types.ObjectId[];
}

export interface IStudyPlan {
  title: string;
  slug: string;
  description: string;
  difficulty: StudyPlanDifficulty;
  estimatedDuration: string;
  topics: string[];
  sections: IStudyPlanSection[];
  dailyGoalCount: number;
  isPublished: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export type StudyPlanDocument = Document<Types.ObjectId, object, IStudyPlan> & IStudyPlan;

const StudyPlanSectionSchema = new Schema<IStudyPlanSection>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
    problemIds: [{ type: Schema.Types.ObjectId, ref: "Problem" }],
  },
  { _id: true }
);

const StudyPlanSchema = new Schema<IStudyPlan>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "beginner",
      index: true,
    },
    estimatedDuration: { type: String, default: "2 Weeks" },
    topics: [{ type: String, trim: true }],
    sections: [StudyPlanSectionSchema],
    dailyGoalCount: { type: Number, default: 1, min: 1 },
    isPublished: { type: Boolean, default: true, index: true },
    version: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export const StudyPlan: mongoose.Model<IStudyPlan> =
  (mongoose.models.StudyPlan as mongoose.Model<IStudyPlan>) ||
  mongoose.model<IStudyPlan>("StudyPlan", StudyPlanSchema);
