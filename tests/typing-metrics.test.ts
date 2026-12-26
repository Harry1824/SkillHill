import { describe, it, expect } from "vitest";
import { calculateTypingMetrics, CreateTypingAttemptSchema } from "@skillhill/contracts";

describe("Deterministic Typing Metrics Calculation Engine", () => {
  it("calculates accurate Gross and Net WPM for standard typing pace", () => {
    // 300 characters in 60 seconds (1 minute) with 0 uncorrected errors
    // Words = 300 / 5 = 60 words
    // WPM = 60 / 1 = 60 WPM
    const metrics = calculateTypingMetrics({
      totalCharsTyped: 300,
      correctChars: 300,
      uncorrectedErrors: 0,
      elapsedSeconds: 60,
      passageLength: 500,
      durationSeconds: 60,
    });

    expect(metrics.grossWpm).toBe(60);
    expect(metrics.netWpm).toBe(60);
    expect(metrics.accuracy).toBe(100);
    expect(metrics.completionPercent).toBe(60);
    expect(metrics.correctChars).toBe(300);
    expect(metrics.incorrectChars).toBe(0);
  });

  it("penalizes uncorrected errors in Net WPM while retaining accurate Gross WPM", () => {
    // 300 characters in 60s with 4 uncorrected errors
    // Gross WPM = (300 / 5) / 1 = 60
    // Net WPM = ((300 / 5) - 4) / 1 = 56
    // Accuracy = (296 / 300) * 100 = 98.7%
    const metrics = calculateTypingMetrics({
      totalCharsTyped: 300,
      correctChars: 296,
      uncorrectedErrors: 4,
      elapsedSeconds: 60,
      passageLength: 500,
      durationSeconds: 60,
    });

    expect(metrics.grossWpm).toBe(60);
    expect(metrics.netWpm).toBe(56);
    expect(metrics.accuracy).toBe(98.7);
    expect(metrics.incorrectChars).toBe(4);
  });

  it("handles zero elapsed time defensively without division by zero", () => {
    // Immediate startup edge case: 0 characters, 0 elapsed seconds
    const metrics = calculateTypingMetrics({
      totalCharsTyped: 0,
      correctChars: 0,
      uncorrectedErrors: 0,
      elapsedSeconds: 0,
      passageLength: 300,
      durationSeconds: 30,
    });

    expect(metrics.grossWpm).toBe(0);
    expect(metrics.netWpm).toBe(0);
    expect(metrics.accuracy).toBe(100);
    expect(metrics.completionPercent).toBe(0);
    expect(metrics.elapsedSeconds).toBe(0);
  });

  it("clamps Net WPM to zero when error penalty exceeds total words typed", () => {
    // 20 characters typed (4 words), but 10 uncorrected errors: Net would be negative (-6)
    const metrics = calculateTypingMetrics({
      totalCharsTyped: 20,
      correctChars: 10,
      uncorrectedErrors: 10,
      elapsedSeconds: 15,
      passageLength: 200,
      durationSeconds: 15,
    });

    expect(metrics.grossWpm).toBeGreaterThan(0);
    expect(metrics.netWpm).toBe(0); // Strictly non-negative
    expect(metrics.accuracy).toBe(50);
  });

  it("handles short durations like 15 seconds accurately", () => {
    // 150 characters in 15 seconds = 30 words in 0.25 min = 120 WPM
    const metrics = calculateTypingMetrics({
      totalCharsTyped: 150,
      correctChars: 150,
      uncorrectedErrors: 0,
      elapsedSeconds: 15,
      passageLength: 300,
      durationSeconds: 15,
    });

    expect(metrics.grossWpm).toBe(120);
    expect(metrics.netWpm).toBe(120);
    expect(metrics.accuracy).toBe(100);
    expect(metrics.completionPercent).toBe(50);
  });

  it("validates realistic bounds on CreateTypingAttemptSchema", () => {
    // Valid attempt
    const valid = CreateTypingAttemptSchema.safeParse({
      wpm: 85,
      grossWpm: 90,
      accuracy: 96.5,
      durationSeconds: 60,
      elapsedSeconds: 60,
      correctChars: 430,
      incorrectChars: 5,
      totalChars: 435,
      passageCategory: "programming",
      passageTitle: "Asynchronous JavaScript",
      completed: true,
    });
    expect(valid.success).toBe(true);

    // Negative WPM rejected
    const invalidWpm = CreateTypingAttemptSchema.safeParse({
      wpm: -5,
      grossWpm: 50,
      accuracy: 90,
      durationSeconds: 60,
      elapsedSeconds: 60,
      correctChars: 100,
      incorrectChars: 0,
      totalChars: 100,
      passageCategory: "general",
    });
    expect(invalidWpm.success).toBe(false);

    // Implausible WPM > 300 rejected
    const cheatWpm = CreateTypingAttemptSchema.safeParse({
      wpm: 500,
      grossWpm: 500,
      accuracy: 100,
      durationSeconds: 15,
      elapsedSeconds: 15,
      correctChars: 1000,
      incorrectChars: 0,
      totalChars: 1000,
      passageCategory: "general",
    });
    expect(cheatWpm.success).toBe(false);

    // Invalid duration rejected
    const invalidDuration = CreateTypingAttemptSchema.safeParse({
      wpm: 60,
      grossWpm: 60,
      accuracy: 100,
      durationSeconds: 45, // Not in [15, 30, 60, 120]
      elapsedSeconds: 45,
      correctChars: 200,
      incorrectChars: 0,
      totalChars: 200,
      passageCategory: "literature",
    });
    expect(invalidDuration.success).toBe(false);
  });
});
