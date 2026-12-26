import { z } from "zod";
import type { DivisionTier } from "./rating.js";

/**
 * Public User Profile DTO with safe, non-sensitive identity metadata.
 */
export interface PublicProfileDto {
  userId: string;
  username: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  customAvatarUrl?: string;
  bio?: string;
  createdAt: string;
  competitiveRating: number;
  highestRating: number;
  division: DivisionTier;
  ratedContestCount: number;
  isOwner: boolean;
  email?: string; // Strictly provided only if isOwner === true
}

/**
 * Item in the user's solved problems list.
 */
export interface SolvedProblemItemDto {
  problemId: string;
  title: string;
  slug: string;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  firstSolvedAt: string;
}

/**
 * Paginated response for solved problems.
 */
export interface SolvedProblemsResponseDto {
  problems: SolvedProblemItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Filter schema for solved problems queries.
 */
export const SolvedProblemsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  difficulty: z.enum(["all", "easy", "medium", "hard"]).optional().default("all"),
  search: z.string().trim().max(100).optional(),
});
export type SolvedProblemsQuery = z.infer<typeof SolvedProblemsQuerySchema>;

/**
 * Contest activity item in user profile.
 */
export interface UserContestItemDto {
  id: string;
  title: string;
  slug: string;
  status: "upcoming" | "live" | "ended";
  startTime: string;
  endTime: string;
  durationMinutes: number;
  isRegistered: boolean;
  userRank?: number;
  userScore?: number;
  solvedCount?: number;
  penaltyTimeMs?: number;
  isVirtual?: boolean;
}

/**
 * Grouped user contest activity.
 */
export interface UserContestsResponseDto {
  ongoing: UserContestItemDto[];
  upcoming: UserContestItemDto[];
  recent: UserContestItemDto[];
  virtualSessions?: Array<{
    sessionId: string;
    contestId: string;
    contestTitle: string;
    status: "active" | "completed" | "abandoned";
    startTime: string;
    endTime: string;
    score: number;
    problemsSolved: number;
  }>;
}

/**
 * Authoritative, verified achievement badge.
 */
export interface AchievementBadgeDto {
  id: string;
  title: string;
  description: string;
  category: "solving" | "contests" | "rating" | "typing" | "learning";
  icon: string;
  isUnlocked: boolean;
  unlockedAt?: string;
  progressText?: string;
}

/**
 * Update profile input schema.
 */
export const UpdateProfileInputSchema = z.object({
  firstName: z.string().trim().min(1, "First name cannot be empty").max(50),
  lastName: z.string().trim().max(50).optional(),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username cannot exceed 30 characters")
    .regex(/^[a-zA-Z0-9_-]+$/, "Username may only contain letters, numbers, underscores, and dashes")
    .optional(),
  bio: z.string().trim().max(300, "Bio cannot exceed 300 characters").optional(),
  avatarUrl: z.string().trim().url("Invalid avatar URL").max(500).optional().or(z.literal("")),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;
