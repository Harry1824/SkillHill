import { z } from "zod";
import { ProgrammingLanguageSchema } from "./problems.js";

export const SubmissionVerdictSchema = z.enum([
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
]);
export type SubmissionVerdict = z.infer<typeof SubmissionVerdictSchema>;

export const SubmitCodeRequestSchema = z.object({
  problemId: z.string().min(1, "Problem ID is required"),
  contestId: z.string().optional(),
  language: ProgrammingLanguageSchema,
  code: z
    .string()
    .min(1, "Code content cannot be empty")
    .max(65536, "Code exceeds maximum allowed size (64KB)"),
});
export type SubmitCodeRequest = z.infer<typeof SubmitCodeRequestSchema>;

export const RunCodeRequestSchema = z.object({
  problemId: z.string().min(1, "Problem ID is required"),
  language: ProgrammingLanguageSchema,
  code: z
    .string()
    .min(1, "Code content cannot be empty")
    .max(65536, "Code exceeds maximum allowed size (64KB)"),
  customInput: z.string().max(8192, "Custom input exceeds 8KB").optional(),
});
export type RunCodeRequest = z.infer<typeof RunCodeRequestSchema>;

export interface SubmissionResultDto {
  id: string;
  userId: string;
  problemId: string;
  contestId?: string;
  language: string;
  verdict: SubmissionVerdict;
  executionTimeMs: number;
  memoryUsedMb: number;
  passedTestCases: number;
  totalTestCases: number;
  compilationError?: string;
  createdAt: string;
}

export interface UserStatsDto {
  totalSubmissions: number;
  acceptedSubmissions: number;
  solvedCount: number;
  acceptanceRate: number;
  difficultyBreakdown: {
    easy: number;
    medium: number;
    hard: number;
  };
}

export interface RecentSubmissionDto {
  id: string;
  problemId: string;
  problemTitle: string;
  problemSlug: string;
  difficulty: "easy" | "medium" | "hard";
  language: string;
  verdict: SubmissionVerdict;
  executionTimeMs: number;
  memoryUsedMb: number;
  passedTestCases: number;
  totalTestCases: number;
  createdAt: string;
}
