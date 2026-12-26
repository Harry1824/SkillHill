import mongoose, { Document, Schema, Types } from "mongoose";
import { ProblemDifficulty } from "@skillhill/contracts";

export interface ITestCase {
  _id?: Types.ObjectId;
  input: string;
  expectedOutput: string;
  isSample: boolean;
  explanation?: string;
}

export interface IProblem {
  title: string;
  slug: string;
  description: string;
  difficulty: ProblemDifficulty;
  tags: string[];
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  testCases: ITestCase[];
  starterTemplates: Record<string, string>;
  solvedCount: number;
  submissionCount: number;
  authorId?: Types.ObjectId;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type ProblemDocument = Document<Types.ObjectId, object, IProblem> & IProblem;

const TestCaseSchema = new Schema<ITestCase>(
  {
    input: { type: String, required: true },
    expectedOutput: { type: String, required: true },
    isSample: { type: Boolean, default: false },
    explanation: { type: String },
  },
  { _id: true }
);

const ProblemSchema = new Schema<IProblem>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ["easy", "medium", "hard"],
      required: true,
      default: "medium",
    },
    tags: [{ type: String, trim: true }],
    inputFormat: { type: String, default: "" },
    outputFormat: { type: String, default: "" },
    constraints: { type: String, default: "" },
    timeLimitMs: { type: Number, default: 2000, min: 100, max: 10000 },
    memoryLimitMb: { type: Number, default: 256, min: 16, max: 1024 },
    testCases: [TestCaseSchema],
    starterTemplates: { type: Map, of: String, default: () => ({}) },
    solvedCount: { type: Number, default: 0 },
    submissionCount: { type: Number, default: 0 },
    authorId: { type: Schema.Types.ObjectId, ref: "User" },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Problem =
  mongoose.models.Problem || mongoose.model<IProblem>("Problem", ProblemSchema);
