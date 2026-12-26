import { Types } from "mongoose";
import { RatingEvent } from "./models/rating-event.model.js";
import { User, IUser } from "../auth/models/user.model.js";
import { Contest } from "../contests/models/contest.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import {
  DivisionTier,
  getDivisionFromRating,
  RatingEventDto,
  UserRatingProfileDto,
  RatingLeaderboardEntryDto,
  ContestRatingCalculationResult,
} from "@skillhill/contracts";
import { NotFoundError, BadRequestError } from "../../middleware/error-handler.js";
import { logger } from "../../infrastructure/logger.js";
import { generateUniqueUsername } from "../auth/utils/username.utils.js";

export class RatingService {
  /**
   * Finalizes contest rating changes using the Skill Hill Pairwise Elo rating algorithm.
   * Completely idempotent: if contest is already finalized, returns existing results.
   */
  async finalizeContestRating(contestId: string): Promise<ContestRatingCalculationResult> {
    const contest = await Contest.findById(contestId);
    if (!contest) {
      throw new NotFoundError("Contest not found");
    }

    if (!contest.isRated) {
      throw new BadRequestError("This contest is marked as unrated. Official rating cannot be finalized.");
    }

    const now = new Date();
    if (contest.status !== "ended" && contest.status !== "settled" && new Date(contest.endTime) > now) {
      throw new BadRequestError("Contest has not ended yet. Cannot finalize ratings before contest concludes.");
    }

    // Check if already finalized
    if (contest.isRatingFinalized) {
      const existingEvents = await RatingEvent.find({ contestId: contest._id })
        .populate("userId", "username")
        .sort({ rank: 1 })
        .lean();

      return {
        contestId: contest._id.toString(),
        contestTitle: contest.title,
        totalParticipants: existingEvents.length,
        ratingEvents: existingEvents.map((e) => {
          const u = e.userId as any;
          return {
            userId: u?._id ? u._id.toString() : e.userId.toString(),
            username: u?.username || "Player",
            rank: e.rank,
            previousRating: e.previousRating,
            newRating: e.newRating,
            ratingChange: e.ratingChange,
            division: e.division,
          };
        }),
        calculatedAt: contest.ratingFinalizedAt ? contest.ratingFinalizedAt.toISOString() : now.toISOString(),
      };
    }

    // Determine participants: registered users who participated, or users who submitted official solutions
    const registeredUserIds = (contest.registeredUserIds || []).map((id: any) => id.toString());

    // Official submissions only (strictly exclude virtual submissions)
    const submissions = await Submission.find({
      contestId: contest._id,
      isVirtual: { $ne: true },
    }).lean();

    // Map user stats
    const participantMap = new Map<
      string,
      {
        userId: string;
        solvedCount: number;
        penaltyMs: number;
        submittedProblemIds: Set<string>;
      }
    >();

    // Register active participants who submitted
    for (const sub of submissions) {
      const uid = sub.userId.toString();
      if (!participantMap.has(uid)) {
        participantMap.set(uid, {
          userId: uid,
          solvedCount: 0,
          penaltyMs: 0,
          submittedProblemIds: new Set(),
        });
      }
      const p = participantMap.get(uid)!;
      p.submittedProblemIds.add(sub.problemId.toString());
      if (sub.verdict === "accepted") {
        p.solvedCount += 1;
        p.penaltyMs += sub.executionTimeMs || 10;
      }
    }

    // Also include any registered users who had zero submissions
    for (const uid of registeredUserIds) {
      if (!participantMap.has(uid)) {
        participantMap.set(uid, {
          userId: uid,
          solvedCount: 0,
          penaltyMs: 999999999, // maximum penalty
          submittedProblemIds: new Set(),
        });
      }
    }

    const participantList = Array.from(participantMap.values());
    if (participantList.length === 0) {
      // Mark contest finalized even if no participants
      contest.isRatingFinalized = true;
      contest.ratingFinalizedAt = now;
      await contest.save();

      return {
        contestId: contest._id.toString(),
        contestTitle: contest.title,
        totalParticipants: 0,
        ratingEvents: [],
        calculatedAt: now.toISOString(),
      };
    }

    // Sort participants: solvedCount DESC, penaltyMs ASC
    participantList.sort((a, b) => {
      if (b.solvedCount !== a.solvedCount) {
        return b.solvedCount - a.solvedCount;
      }
      return a.penaltyMs - b.penaltyMs;
    });

    // Assign standard competition ranks (handles ties)
    const rankedParticipants: Array<{
      userId: string;
      rank: number;
      solvedCount: number;
      penaltyMs: number;
    }> = [];

    let currentRank = 1;
    for (let i = 0; i < participantList.length; i++) {
      if (i > 0) {
        const prev = participantList[i - 1];
        const curr = participantList[i];
        if (curr.solvedCount === prev.solvedCount && curr.penaltyMs === prev.penaltyMs) {
          // Tied with previous
          rankedParticipants.push({ ...curr, rank: rankedParticipants[i - 1].rank });
          currentRank++;
          continue;
        }
      }
      rankedParticipants.push({ ...participantList[i], rank: currentRank });
      currentRank++;
    }

    // Load user pre-contest ratings from database
    const userIds = rankedParticipants.map((p) => new Types.ObjectId(p.userId));
    const users = await User.find({ _id: { $in: userIds } }).lean();
    const userMap = new Map<string, IUser & { _id: Types.ObjectId }>();
    for (const u of users) {
      userMap.set((u as any)._id.toString(), u as any);
    }

    const N = rankedParticipants.length;
    const computedResults: Array<{
      userId: string;
      username: string;
      rank: number;
      previousRating: number;
      newRating: number;
      ratingChange: number;
      division: DivisionTier;
    }> = [];

    // Pairwise Elo calculation
    for (let i = 0; i < N; i++) {
      const p1 = rankedParticipants[i];
      const u1 = userMap.get(p1.userId);
      const preRating1 = u1?.competitiveRating ?? 1200;
      const contestCount1 = u1?.ratedContestCount ?? 0;
      // K = 50 for provisional (< 5 contests), K = 30 for established
      const K1 = contestCount1 < 5 ? 50 : 30;

      let deltaSum = 0;
      if (N > 1) {
        for (let j = 0; j < N; j++) {
          if (i === j) continue;
          const p2 = rankedParticipants[j];
          const u2 = userMap.get(p2.userId);
          const preRating2 = u2?.competitiveRating ?? 1200;

          // Expected score: E_ij = 1 / (1 + 10^((R_j - R_i) / 400))
          const expected = 1 / (1 + Math.pow(10, (preRating2 - preRating1) / 400));

          // Actual score S_ij
          let actual = 0.5;
          if (p1.rank < p2.rank) {
            actual = 1.0;
          } else if (p1.rank > p2.rank) {
            actual = 0.0;
          }

          deltaSum += actual - expected;
        }
      }

      const ratingChange = N > 1 ? Math.round((K1 / (N - 1)) * deltaSum) : 0;
      // Floor at 500
      const newRating = Math.max(500, preRating1 + ratingChange);
      const division = getDivisionFromRating(newRating);

      computedResults.push({
        userId: p1.userId,
        username: u1?.username || "Player",
        rank: p1.rank,
        previousRating: preRating1,
        newRating,
        ratingChange,
        division,
      });
    }

    // Persist RatingEvents and update Users idempotently
    for (const res of computedResults) {
      await RatingEvent.findOneAndUpdate(
        { userId: new Types.ObjectId(res.userId), contestId: contest._id },
        {
          $set: {
            previousRating: res.previousRating,
            newRating: res.newRating,
            ratingChange: res.ratingChange,
            rank: res.rank,
            performanceScore: res.newRating,
            division: res.division,
            algorithmVersion: 1,
            calculatedAt: now,
          },
        },
        { upsert: true, new: true }
      );

      const userDoc = await User.findById(res.userId);
      if (userDoc) {
        userDoc.competitiveRating = res.newRating;
        userDoc.highestRating = Math.max(userDoc.highestRating ?? 1200, res.newRating);
        userDoc.division = res.division;
        userDoc.ratedContestCount = (userDoc.ratedContestCount ?? 0) + 1;
        await userDoc.save();
      }
    }

    contest.isRatingFinalized = true;
    contest.ratingFinalizedAt = now;
    await contest.save();

    logger.info(
      { contestId, participants: N },
      "Official competitive rating finalized successfully"
    );

    return {
      contestId: contest._id.toString(),
      contestTitle: contest.title,
      totalParticipants: N,
      ratingEvents: computedResults,
      calculatedAt: now.toISOString(),
    };
  }

  /**
   * Controlled admin recalculation / rejudge compensation.
   * Safely rewinds previous rating events for this contest and re-runs the calculation.
   */
  async recalculateContestRating(contestId: string): Promise<ContestRatingCalculationResult> {
    const contest = await Contest.findById(contestId);
    if (!contest) {
      throw new NotFoundError("Contest not found");
    }

    // 1. Find existing events for this contest to rewind user records safely
    const existingEvents = await RatingEvent.find({ contestId: contest._id });
    for (const ev of existingEvents) {
      const user = await User.findById(ev.userId);
      if (user) {
        // Rewind rating change and decrement contest count
        user.competitiveRating = Math.max(500, (user.competitiveRating ?? 1200) - ev.ratingChange);
        user.division = getDivisionFromRating(user.competitiveRating);
        user.ratedContestCount = Math.max(0, (user.ratedContestCount ?? 1) - 1);
        await user.save();
      }
    }

    // 2. Clear old events for this contest
    await RatingEvent.deleteMany({ contestId: contest._id });

    // 3. Reset contest rating finalized flag
    contest.isRatingFinalized = false;
    contest.ratingFinalizedAt = undefined;
    await contest.save();

    // 4. Re-run finalization
    return this.finalizeContestRating(contestId);
  }

  /**
   * Retrieves player's complete rating profile and historical progression events.
   */
  async getUserRatingProfile(userId: string): Promise<UserRatingProfileDto> {
    let user: any = null;
    if (Types.ObjectId.isValid(userId)) {
      user = await User.findById(userId).lean();
      if (user && !user.username) {
        const candidateBase =
          (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
          user.email.split("@")[0] ||
          "player";
        const provisionedUsername = await generateUniqueUsername(candidateBase);
        await User.findByIdAndUpdate(user._id, { $set: { username: provisionedUsername } });
        user.username = provisionedUsername;
      }
    }
    if (!user) {
      const escaped = userId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      user = await User.findOne({ username: new RegExp(`^${escaped}$`, "i") }).lean();
    }
    if (!user) {
      // Fallback repair check for legacy accounts missing username
      const parts = userId.split("_");
      const firstNamePart = parts[0];
      const lastNamePart = parts.slice(1).join(" ");
      const escapedFirst = firstNamePart.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const escapedEmail = userId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const queryCandidates: any[] = [{ email: new RegExp(`^${escapedEmail}@`, "i") }];
      if (lastNamePart) {
        const escapedLast = lastNamePart.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        queryCandidates.push({
          firstName: new RegExp(`^${escapedFirst}$`, "i"),
          lastName: new RegExp(`^${escapedLast}$`, "i"),
        });
      } else {
        queryCandidates.push({
          firstName: new RegExp(`^${escapedFirst}$`, "i"),
        });
      }

      const legacyUser = await User.findOne({
        $and: [
          {
            $or: [
              { username: { $exists: false } },
              { username: null },
              { username: "" },
            ],
          },
          { $or: queryCandidates },
        ],
      });

      if (legacyUser) {
        const candidateBase = userId;
        const resolvedUsername = await generateUniqueUsername(candidateBase);
        legacyUser.username = resolvedUsername;
        await legacyUser.save();
        user = legacyUser.toObject();
      }
    }
    if (!user) {
      throw new NotFoundError("User not found");
    }

    const events = await RatingEvent.find({ userId: user._id })
      .populate("contestId", "title slug")
      .sort({ calculatedAt: 1 })
      .lean();

    const currentRating = user.competitiveRating ?? 1200;
    const highestRating = user.highestRating ?? currentRating;
    const division = user.division ?? getDivisionFromRating(currentRating);

    const recentEvents: RatingEventDto[] = events.map((ev: any) => {
      const c = ev.contestId as any;
      return {
        id: ev._id.toString(),
        userId: ev.userId.toString(),
        contestId: c?._id ? c._id.toString() : ev.contestId.toString(),
        contestTitle: c?.title || "Contest",
        contestSlug: c?.slug || "contest",
        previousRating: ev.previousRating,
        newRating: ev.newRating,
        ratingChange: ev.ratingChange,
        rank: ev.rank,
        division: ev.division,
        calculatedAt: ev.calculatedAt ? new Date(ev.calculatedAt).toISOString() : new Date().toISOString(),
        algorithmVersion: ev.algorithmVersion || 1,
      };
    });

    return {
      userId: user._id.toString(),
      username: user.username || "Player",
      currentRating,
      highestRating,
      division,
      ratedContestCount: user.ratedContestCount ?? recentEvents.length,
      recentEvents,
    };
  }

  /**
   * Competitive Rating Leaderboard with divisions.
   */
  async getRatingLeaderboard(limit = 50, page = 1): Promise<{
    entries: RatingLeaderboardEntryDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const query = {
      role: "user",
      accountStatus: "active",
      competitiveRating: { $exists: true },
    };

    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .sort({ competitiveRating: -1, ratedContestCount: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const startRank = (page - 1) * limit + 1;
    const entries: RatingLeaderboardEntryDto[] = users.map((u: any, idx) => {
      const rating = u.competitiveRating ?? 1200;
      return {
        rank: startRank + idx,
        userId: u._id.toString(),
        username: u.username || "Player",
        rating,
        division: u.division || getDivisionFromRating(rating),
        ratedContestCount: u.ratedContestCount || 0,
        avatarUrl: u.customAvatarUrl || u.googleAvatarUrl || u.githubAvatarUrl || u.avatarUrl || "",
      };
    });

    return { entries, total, page, limit };
  }
}
