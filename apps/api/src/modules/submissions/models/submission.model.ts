import mongoose, { Document, Schema, Types } from "mongoose";
import { SubmissionVerdict, ProgrammingLanguage } from "@skillhill/contracts";

export interface ITestCaseResult {
  testCaseIndex: number;
  isSample: boolean;
  passed: boolean;
  actualOutput?: string;
  expectedOutput?: string;
  executionTimeMs: number;
  memoryUsedMb: number;
  error?: string;
}

export interface ISubmission {
  userId: Types.ObjectId;
  problemId: Types.ObjectId;
  contestId?: Types.ObjectId;
  virtualSessionId?: Types.ObjectId;
  isVirtual?: boolean;
  language: ProgrammingLanguage;
  code: string;
  verdict: SubmissionVerdict;
  executionTimeMs: number;
  memoryUsedMb: number;
  passedTestCases: number;
  totalTestCases: number;
  compilationError?: string;
  retryCount?: number;
  testCaseResults: ITestCaseResult[];
  createdAt: Date;
  updatedAt: Date;
}

export type SubmissionDocument = Document<Types.ObjectId, object, ISubmission> & ISubmission;

const TestCaseResultSchema = new Schema<ITestCaseResult>(
  {
    testCaseIndex: { type: Number, required: true },
    isSample: { type: Boolean, default: false },
    passed: { type: Boolean, required: true },
    actualOutput: { type: String },
    expectedOutput: { type: String },
    executionTimeMs: { type: Number, default: 0 },
    memoryUsedMb: { type: Number, default: 0 },
    error: { type: String },
  },
  { _id: false }
);

const SubmissionSchema = new Schema<ISubmission>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    problemId: { type: Schema.Types.ObjectId, ref: "Problem", required: true, index: true },
    contestId: { type: Schema.Types.ObjectId, ref: "Contest", index: true },
    virtualSessionId: { type: Schema.Types.ObjectId, ref: "VirtualContestSession", index: true },
    isVirtual: { type: Boolean, default: false, index: true },
    language: {
      type: String,
      enum: ["python", "javascript", "typescript", "cpp", "java"],
      required: true,
    },
    code: { type: String, required: true, maxlength: 65536 },
    verdict: {
      type: String,
      enum: [
        "pending",
        "queued",
        "running",
        "accepted",
        "wrong_answer",
        "time_limit_exceeded",
        "memory_limit_exceeded",
        "runtime_error",
        "compilation_error",
        "system_error",
      ],
      default: "queued",
      index: true,
    },
    executionTimeMs: { type: Number, default: 0 },
    memoryUsedMb: { type: Number, default: 0 },
    passedTestCases: { type: Number, default: 0 },
    totalTestCases: { type: Number, default: 0 },
    compilationError: { type: String },
    retryCount: { type: Number, default: 0 },
    testCaseResults: [TestCaseResultSchema],
  },
  { timestamps: true }
);

SubmissionSchema.index({ userId: 1, problemId: 1, createdAt: -1 });
SubmissionSchema.index({ contestId: 1, createdAt: -1 });
SubmissionSchema.index({ verdict: 1, createdAt: -1 });

export const Submission =
  mongoose.models.Submission ||
  mongoose.model<ISubmission>("Submission", SubmissionSchema);
