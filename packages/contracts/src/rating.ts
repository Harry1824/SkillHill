import { z } from "zod";

export const DivisionTierSchema = z.enum([
  "Beginner",
  "Intermediate",
  "Advanced",
  "Expert",
  "Elite",
]);
export type DivisionTier = z.infer<typeof DivisionTierSchema>;

export const DIVISION_THRESHOLDS = {
  Beginner: { min: 0, max: 1199, label: "Beginner", color: "text-zinc-400 border-zinc-700 bg-zinc-800/40" },
  Intermediate: { min: 1200, max: 1499, label: "Intermediate", color: "text-emerald-400 border-emerald-500/40 bg-emerald-950/30" },
  Advanced: { min: 1500, max: 1799, label: "Advanced", color: "text-sky-400 border-sky-500/40 bg-sky-950/30" },
  Expert: { min: 1800, max: 2099, label: "Expert", color: "text-purple-400 border-purple-500/40 bg-purple-950/30" },
  Elite: { min: 2100, max: 9999, label: "Elite", color: "text-orange-400 border-orange-500/40 bg-orange-950/30" },
} as const;

export function getDivisionFromRating(rating: number): DivisionTier {
  if (rating >= 2100) return "Elite";
  if (rating >= 1800) return "Expert";
  if (rating >= 1500) return "Advanced";
  if (rating >= 1200) return "Intermediate";
  return "Beginner";
}

export interface RatingEventDto {
  id: string;
  userId: string;
  contestId: string;
  contestTitle: string;
  contestSlug: string;
  previousRating: number;
  newRating: number;
  ratingChange: number;
  rank: number;
  division: DivisionTier;
  calculatedAt: string;
  algorithmVersion: number;
}

export interface UserRatingProfileDto {
  userId: string;
  username: string;
  currentRating: number;
  highestRating: number;
  division: DivisionTier;
  ratedContestCount: number;
  recentEvents: RatingEventDto[];
}

export interface RatingLeaderboardEntryDto {
  rank: number;
  userId: string;
  username: string;
  rating: number;
  division: DivisionTier;
  ratedContestCount: number;
  avatarUrl?: string;
}

export interface ContestRatingCalculationResult {
  contestId: string;
  contestTitle: string;
  totalParticipants: number;
  ratingEvents: Array<{
    userId: string;
    username: string;
    rank: number;
    previousRating: number;
    newRating: number;
    ratingChange: number;
    division: DivisionTier;
  }>;
  calculatedAt: string;
}
