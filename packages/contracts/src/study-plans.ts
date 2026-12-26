import { z } from "zod";

export const StudyPlanDifficultySchema = z.enum(["beginner", "intermediate", "advanced"]);
export type StudyPlanDifficulty = z.infer<typeof StudyPlanDifficultySchema>;

export const StudyPlanSectionSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1, "Section title is required"),
  description: z.string().default(""),
  order: z.number().int().nonnegative().default(0),
  problemIds: z.array(z.string()).default([]),
});
export type StudyPlanSectionDto = z.infer<typeof StudyPlanSectionSchema>;

export const CreateStudyPlanSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(100),
  slug: z.string().min(3).max(100).regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  difficulty: StudyPlanDifficultySchema.default("beginner"),
  estimatedDuration: z.string().default("2 Weeks"),
  topics: z.array(z.string()).default([]),
  sections: z.array(StudyPlanSectionSchema).default([]),
  dailyGoalCount: z.number().int().positive().default(1),
  isPublished: z.boolean().default(true),
});
export type CreateStudyPlanInput = z.infer<typeof CreateStudyPlanSchema>;

export const UpdateStudyPlanSchema = CreateStudyPlanSchema.partial();
export type UpdateStudyPlanInput = z.infer<typeof UpdateStudyPlanSchema>;

export interface StudyPlanProblemSummary {
  id: string;
  title: string;
  slug: string;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  isSolved?: boolean;
}

export interface StudyPlanDetailSection {
  id: string;
  title: string;
  description: string;
  order: number;
  problemIds: string[];
  problems: StudyPlanProblemSummary[];
}

export interface StudyPlanDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: StudyPlanDifficulty;
  estimatedDuration: string;
  topics: string[];
  sections: StudyPlanDetailSection[];
  totalProblems: number;
  isPublished: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  enrollment?: StudyPlanEnrollmentDto | null;
}

export interface StudyPlanSummaryDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: StudyPlanDifficulty;
  estimatedDuration: string;
  topics: string[];
  totalProblems: number;
  isPublished: boolean;
  version: number;
  isEnrolled?: boolean;
  progressPercent?: number;
  completedProblems?: number;
}

export interface StudyPlanEnrollmentDto {
  id: string;
  userId: string;
  planId: string;
  planSlug: string;
  planTitle: string;
  planVersion: number;
  status: "active" | "completed" | "archived";
  enrolledAt: string;
  completedAt?: string;
  lastActivityAt: string;
  solvedProblemIds: string[];
  totalProblems: number;
  progressPercent: number;
  dailyGoalStreak: number;
  lastGoalDate?: string;
}
