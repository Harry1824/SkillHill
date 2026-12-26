import { z } from "zod";

export const TypingDurationSchema = z.union([
  z.literal(15),
  z.literal(30),
  z.literal(60),
  z.literal(120),
]);
export type TypingDuration = z.infer<typeof TypingDurationSchema>;

export const TypingCategorySchema = z.enum(["general", "programming", "literature"]);
export type TypingCategory = z.infer<typeof TypingCategorySchema>;

export const CreateTypingAttemptSchema = z.object({
  wpm: z.number().min(0).max(300),
  grossWpm: z.number().min(0).max(350),
  accuracy: z.number().min(0).max(100),
  durationSeconds: TypingDurationSchema,
  elapsedSeconds: z.number().min(1).max(300),
  correctChars: z.number().int().min(0),
  incorrectChars: z.number().int().min(0),
  totalChars: z.number().int().min(0),
  passageCategory: TypingCategorySchema,
  passageTitle: z.string().max(100).optional(),
  completed: z.boolean().default(false),
});
export type CreateTypingAttemptInput = z.infer<typeof CreateTypingAttemptSchema>;

export interface TypingAttemptDto {
  id: string;
  userId: string;
  wpm: number;
  grossWpm: number;
  accuracy: number;
  durationSeconds: TypingDuration;
  elapsedSeconds: number;
  correctChars: number;
  incorrectChars: number;
  totalChars: number;
  passageCategory: TypingCategory;
  passageTitle?: string;
  completed: boolean;
  createdAt: string;
}

export interface TypingStatsDto {
  personalBestWpm: number;
  averageWpm: number;
  averageAccuracy: number;
  totalTestsCompleted: number;
  totalCharactersTyped: number;
  preferredDuration: TypingDuration;
}

export interface CalculationInput {
  totalCharsTyped: number;
  correctChars: number;
  uncorrectedErrors: number;
  elapsedSeconds: number;
  passageLength: number;
  durationSeconds: TypingDuration;
}

export interface CalculatedTypingMetrics {
  grossWpm: number;
  netWpm: number;
  accuracy: number;
  completionPercent: number;
  correctChars: number;
  incorrectChars: number;
  totalChars: number;
  elapsedSeconds: number;
  durationSeconds: TypingDuration;
}

/**
 * Standard Deterministic Competitive Typing Metrics Calculation
 *
 * Scoring Conventions:
 * 1. A standard typing word is defined as exactly 5 keystrokes/characters.
 * 2. Gross WPM (Speed) = (total keystrokes / 5) / (elapsed minutes).
 * 3. Net WPM (Accuracy-adjusted speed) = max(0, ((total keystrokes / 5) - uncorrected errors) / (elapsed minutes)).
 * 4. Accuracy (%) = (correct characters / total characters typed) * 100.
 * 5. Completion (%) = (correct characters / passage total characters) * 100.
 *
 * Safety & Edge Cases:
 * - Elapsed time is clamped to minimum 0.5s to prevent division by zero at startup.
 * - If 0 characters typed, accuracy is 100% and WPM is 0.
 * - Net WPM cannot be negative.
 */
export function calculateTypingMetrics(input: CalculationInput): CalculatedTypingMetrics {
  const {
    totalCharsTyped,
    correctChars,
    uncorrectedErrors,
    elapsedSeconds,
    passageLength,
    durationSeconds,
  } = input;

  // Safe minimum time of 0.5s prevents division by zero
  const safeElapsedSec = Math.max(0.5, elapsedSeconds);
  const elapsedMinutes = safeElapsedSec / 60;

  // Gross WPM: standard 5 characters per word
  const rawGrossWpm = (totalCharsTyped / 5) / elapsedMinutes;
  const grossWpm = Math.round(rawGrossWpm * 10) / 10;

  // Net WPM: penalizes uncorrected errors remaining in text
  const rawNetWpm = ((totalCharsTyped / 5) - uncorrectedErrors) / elapsedMinutes;
  const netWpm = Math.max(0, Math.round(rawNetWpm * 10) / 10);

  // Accuracy: correct characters over total typed
  let accuracy = 100;
  if (totalCharsTyped > 0) {
    const rawAcc = (correctChars / totalCharsTyped) * 100;
    accuracy = Math.max(0, Math.min(100, Math.round(rawAcc * 10) / 10));
  }

  // Completion percentage
  const completionPercent = passageLength > 0
    ? Math.max(0, Math.min(100, Math.round((correctChars / passageLength) * 1000) / 10))
    : 0;

  return {
    grossWpm,
    netWpm,
    accuracy,
    completionPercent,
    correctChars,
    incorrectChars: uncorrectedErrors,
    totalChars: totalCharsTyped,
    elapsedSeconds: Math.round(elapsedSeconds * 10) / 10,
    durationSeconds,
  };
}
