import { z } from "zod";
import type { Paise } from "./common.js";

export const ContestStatusSchema = z.enum([
  "draft",
  "upcoming",
  "registration_open",
  "live",
  "frozen",
  "ended",
  "settled",
  "cancelled",
]);
export type ContestStatus = z.infer<typeof ContestStatusSchema>;

export interface ContestSummaryDto {
  id: string;
  title: string;
  slug: string;
  status: ContestStatus;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  entryFeePaise: Paise;
  prizePoolPaise: Paise;
  maxParticipants?: number;
  currentParticipants: number;
  isRegistered?: boolean;
  isRated?: boolean;
  isRatingFinalized?: boolean;
}

export interface ContestDetailDto extends ContestSummaryDto {
  description: string;
  rules: string;
  problemIds: string[];
  bannerUrl?: string;
}

export interface LeaderboardEntryDto {
  rank: number;
  userId: string;
  username: string;
  totalScore: number;
  penaltyTimeMs: number;
  solvedProblemsCount: number;
  avatarUrl?: string;
}
