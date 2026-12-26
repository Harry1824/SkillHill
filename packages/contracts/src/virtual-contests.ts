import { z } from "zod";

export const VirtualContestStatusSchema = z.enum(["running", "completed", "abandoned"]);
export type VirtualContestStatus = z.infer<typeof VirtualContestStatusSchema>;

export interface VirtualProblemProgressDto {
  attempts: number;
  solved: boolean;
  solvedAtMinutes?: number;
  score: number;
}

export interface VirtualContestSessionDto {
  id: string;
  userId: string;
  contestId: string;
  contestTitle: string;
  contestSlug: string;
  durationMinutes: number;
  startTime: string;
  endTime: string;
  remainingSeconds: number;
  status: VirtualContestStatus;
  score: number;
  penaltyMinutes: number;
  solvedProblemIds: string[];
  problemStats: Record<string, VirtualProblemProgressDto>;
  createdAt: string;
  updatedAt: string;
}

export interface VirtualContestSummaryDto {
  id: string;
  title: string;
  slug: string;
  durationMinutes: number;
  problemCount: number;
  originalEndTime: string;
  isEligibleForVirtual: boolean;
  userActiveSessionId?: string;
  userCompletedSessionCount: number;
  bestScore?: number;
}

export interface VirtualStandingsEntryDto {
  rank: number;
  userId: string;
  username: string;
  score: number;
  penaltyMinutes: number;
  problemsSolved: number;
  isCurrentUser: boolean;
  isVirtual: boolean;
  submissionCount: number;
}

export interface UpsolvingProblemDto {
  problemId: string;
  title: string;
  slug: string;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  status: "solved_in_contest" | "solved_after" | "reviewed" | "unsolved";
  attemptsDuringContest: number;
  isReviewed: boolean;
}

export interface UpsolvingSummaryDto {
  contestId: string;
  contestTitle: string;
  contestSlug: string;
  totalProblems: number;
  solvedCount: number;
  unsolvedCount: number;
  reviewedCount: number;
  problems: UpsolvingProblemDto[];
}

export const SubmitVirtualCodeSchema = z.object({
  problemId: z.string().min(1, "Problem ID is required"),
  language: z.enum(["javascript", "typescript", "python", "cpp", "java"]),
  code: z.string().min(1, "Code content is required").max(100000, "Code exceeds maximum size"),
});
export type SubmitVirtualCodeInput = z.infer<typeof SubmitVirtualCodeSchema>;
