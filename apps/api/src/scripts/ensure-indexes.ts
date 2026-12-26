import { connectMongo, disconnectMongo } from "../config/database.js";
import { logger } from "../infrastructure/logger.js";
import { User, SessionFamily, RefreshToken, UserKyc } from "../modules/auth/models/index.js";

import { Problem } from "../modules/problems/models/problem.model.js";
import { Contest } from "../modules/contests/models/contest.model.js";
import { Submission } from "../modules/submissions/models/submission.model.js";
import { AdminAuditLog } from "../modules/admin/models/audit-log.model.js";
import { TypingAttempt } from "../modules/typing-test/models/typing-attempt.model.js";
import { RewardConfig } from "../modules/typing-rewards/models/reward-config.model.js";
import { TypingChallenge } from "../modules/typing-rewards/models/typing-challenge.model.js";
import { UserRewardBalance } from "../modules/typing-rewards/models/user-reward-balance.model.js";
import { RewardLedgerEntry } from "../modules/typing-rewards/models/reward-ledger-entry.model.js";
import { RedemptionRequest } from "../modules/typing-rewards/models/redemption-request.model.js";

/**
 * Production Index Management Script.
 * Explicitly builds, updates, and verifies all required unique, compound,
 * and partial filter indexes across the database collections.
 *
 * Run with: npm run db:index
 */
export async function ensureIndexes(): Promise<void> {
  logger.info("Connecting to MongoDB for explicit index management...");
  await connectMongo();

  try {
    logger.info("Creating User indexes...");
    await User.createIndexes();

    logger.info("Creating SessionFamily indexes...");
    await SessionFamily.createIndexes();

    logger.info("Creating RefreshToken indexes...");
    await RefreshToken.createIndexes();

    logger.info("Creating UserKyc indexes...");
    await UserKyc.createIndexes();

    logger.info("Creating Problem indexes...");
    await Problem.createIndexes();

    logger.info("Creating Contest indexes...");
    await Contest.createIndexes();

    logger.info("Creating Submission indexes...");
    await Submission.createIndexes();

    logger.info("Creating AdminAuditLog indexes...");
    await AdminAuditLog.createIndexes();

    logger.info("Creating TypingAttempt indexes...");
    await TypingAttempt.createIndexes();

    logger.info("Creating TypingRewards indexes...");
    await RewardConfig.createIndexes();
    try {
      await TypingChallenge.createIndexes();
    } catch (err: any) {
      if (err?.code === 85 || err?.codeName === "IndexOptionsConflict") {
        try {
          await TypingChallenge.collection.dropIndex("expiresAt_1");
          await TypingChallenge.createIndexes();
        } catch {
          // ignore if already dropped
        }
      } else {
        throw err;
      }
    }
    await UserRewardBalance.createIndexes();
    await RewardLedgerEntry.createIndexes();
    await RedemptionRequest.createIndexes();

    logger.info("Creating StudyPlan & Enrollment indexes...");
    const { StudyPlan } = await import("../modules/study-plans/models/study-plan.model.js");
    const { StudyPlanEnrollment } = await import("../modules/study-plans/models/study-plan-enrollment.model.js");
    await StudyPlan.createIndexes();
    await StudyPlanEnrollment.createIndexes();

    logger.info("Creating Virtual Contest & Upsolving indexes...");
    const { VirtualContestSession } = await import("../modules/contests/models/virtual-contest-session.model.js");
    const { UpsolvingReview } = await import("../modules/contests/models/upsolving-review.model.js");
    await VirtualContestSession.createIndexes();
    await UpsolvingReview.createIndexes();

    logger.info("Creating RatingEvent indexes...");
    const { RatingEvent } = await import("../modules/rating/models/rating-event.model.js");
    await RatingEvent.createIndexes();

    logger.info("All database indexes created and verified successfully.");
  } catch (error) {
    logger.error({ err: error }, "Failed to ensure database indexes");
    throw error;
  } finally {
    await disconnectMongo();
  }
}

import { fileURLToPath } from "url";
import path from "path";

// Allow direct CLI execution
const currentFile = fileURLToPath(import.meta.url);
const executedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (executedFile.toLowerCase() === currentFile.toLowerCase()) {
  ensureIndexes()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
