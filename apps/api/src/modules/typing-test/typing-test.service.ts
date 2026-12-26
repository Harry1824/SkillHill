import { Types } from "mongoose";
import { TypingAttempt, TypingAttemptDocument } from "./models/typing-attempt.model.js";
import type {
  CreateTypingAttemptInput,
  TypingAttemptDto,
  TypingStatsDto,
  TypingDuration,
} from "@skillhill/contracts";

export class TypingTestService {
  async saveAttempt(
    userId: string,
    input: CreateTypingAttemptInput
  ): Promise<TypingAttemptDto> {
    const attempt = await TypingAttempt.create({
      userId: new Types.ObjectId(userId),
      wpm: input.wpm,
      grossWpm: input.grossWpm,
      accuracy: input.accuracy,
      durationSeconds: input.durationSeconds,
      elapsedSeconds: input.elapsedSeconds,
      correctChars: input.correctChars,
      incorrectChars: input.incorrectChars,
      totalChars: input.totalChars,
      passageCategory: input.passageCategory,
      passageTitle: input.passageTitle,
      completed: input.completed,
    });

    return this.mapDocumentToDto(attempt);
  }

  async getUserAttempts(
    userId: string,
    page = 1,
    limit = 10
  ): Promise<{ data: TypingAttemptDto[]; total: number; page: number; totalPages: number }> {
    const clampedLimit = Math.max(1, Math.min(50, limit));
    const clampedPage = Math.max(1, page);
    const skip = (clampedPage - 1) * clampedLimit;

    const userObjectId = new Types.ObjectId(userId);

    const [attempts, total] = await Promise.all([
      TypingAttempt.find({ userId: userObjectId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .exec(),
      TypingAttempt.countDocuments({ userId: userObjectId }).exec(),
    ]);

    return {
      data: attempts.map((doc) => this.mapDocumentToDto(doc)),
      total,
      page: clampedPage,
      totalPages: Math.ceil(total / clampedLimit) || 1,
    };
  }

  async getUserStats(userId: string): Promise<TypingStatsDto> {
    const userObjectId = new Types.ObjectId(userId);

    const attempts = await TypingAttempt.find({ userId: userObjectId })
      .sort({ createdAt: -1 })
      .limit(100)
      .exec();

    if (attempts.length === 0) {
      return {
        personalBestWpm: 0,
        averageWpm: 0,
        averageAccuracy: 100,
        totalTestsCompleted: 0,
        totalCharactersTyped: 0,
        preferredDuration: 60,
      };
    }

    let maxWpm = 0;
    let sumWpm = 0;
    let sumAcc = 0;
    let totalChars = 0;
    const durationCounts: Record<number, number> = {};

    for (const att of attempts) {
      if (att.wpm > maxWpm) maxWpm = att.wpm;
      sumWpm += att.wpm;
      sumAcc += att.accuracy;
      totalChars += att.totalChars;

      durationCounts[att.durationSeconds] = (durationCounts[att.durationSeconds] || 0) + 1;
    }

    let preferredDuration: TypingDuration = 60;
    let highestFreq = 0;
    for (const [durStr, count] of Object.entries(durationCounts)) {
      if (count > highestFreq) {
        highestFreq = count;
        preferredDuration = Number(durStr) as TypingDuration;
      }
    }

    const totalTestsCompleted = attempts.length;
    const averageWpm = Math.round((sumWpm / totalTestsCompleted) * 10) / 10;
    const averageAccuracy = Math.round((sumAcc / totalTestsCompleted) * 10) / 10;

    return {
      personalBestWpm: maxWpm,
      averageWpm,
      averageAccuracy,
      totalTestsCompleted,
      totalCharactersTyped: totalChars,
      preferredDuration,
    };
  }

  private mapDocumentToDto(doc: TypingAttemptDocument): TypingAttemptDto {
    return {
      id: doc._id.toString(),
      userId: doc.userId.toString(),
      wpm: doc.wpm,
      grossWpm: doc.grossWpm,
      accuracy: doc.accuracy,
      durationSeconds: doc.durationSeconds,
      elapsedSeconds: doc.elapsedSeconds,
      correctChars: doc.correctChars,
      incorrectChars: doc.incorrectChars,
      totalChars: doc.totalChars,
      passageCategory: doc.passageCategory,
      passageTitle: doc.passageTitle,
      completed: doc.completed,
      createdAt: doc.createdAt.toISOString(),
    };
  }
}
