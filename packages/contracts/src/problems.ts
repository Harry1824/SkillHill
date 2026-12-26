import { z } from "zod";

export const ProblemDifficultySchema = z.enum(["easy", "medium", "hard"]);
export type ProblemDifficulty = z.infer<typeof ProblemDifficultySchema>;

export const ProgrammingLanguageSchema = z.enum([
  "python",
  "javascript",
  "typescript",
  "cpp",
  "java",
]);
export type ProgrammingLanguage = z.infer<typeof ProgrammingLanguageSchema>;

export interface TestCaseDto {
  id: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
  explanation?: string;
}

export interface ProblemSummaryDto {
  id: string;
  title: string;
  slug: string;
  difficulty: ProblemDifficulty;
  tags: string[];
  solvedCount: number;
  submissionCount?: number;
  acceptanceRate?: number;
  userStatus?: "solved" | "attempted" | "unsolved";
}

export interface ProblemDetailDto extends ProblemSummaryDto {
  description: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  sampleTestCases: TestCaseDto[];
  timeLimitMs: number;
  memoryLimitMb: number;
}
