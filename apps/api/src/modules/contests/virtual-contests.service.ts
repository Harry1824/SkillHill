import { Types } from "mongoose";
import { Contest } from "./models/contest.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { VirtualContestSession, IVirtualContestSession } from "./models/virtual-contest-session.model.js";
import { UpsolvingReview } from "./models/upsolving-review.model.js";
import { User } from "../auth/models/user.model.js";
import { pushJudgeJob } from "../../config/redis.js";
import {
  VirtualContestSessionDto,
  VirtualContestSummaryDto,
  VirtualStandingsEntryDto,
  UpsolvingSummaryDto,
  UpsolvingProblemDto,
} from "@skillhill/contracts";
import { NotFoundError, BadRequestError, ForbiddenError } from "../../middleware/error-handler.js";
import { logger } from "../../infrastructure/logger.js";

export class VirtualContestsService {
  /**
   * List past contests eligible for virtual participation.
   */
  async listEligibleContests(userId?: string): Promise<VirtualContestSummaryDto[]> {
    const now = new Date();
    const contests = await Contest.find({
      status: { $in: ["ended", "settled"] },
      endTime: { $lt: now },
      isPublished: true,
      problemIds: { $exists: true, $not: { $size: 0 } },
    })
      .sort({ endTime: -1 })
      .lean();

    let userSessionsMap = new Map<string, { activeSessionId?: string; count: number; bestScore?: number }>();

    if (userId) {
      const userSessions = await VirtualContestSession.find({
        userId: new Types.ObjectId(userId),
      }).lean();

      for (const s of userSessions) {
        const cId = s.contestId.toString();
        const existing = userSessionsMap.get(cId) || { count: 0, bestScore: 0 };
        existing.count += 1;
        if (s.status === "running" && new Date(s.endTime) > now) {
          existing.activeSessionId = s._id.toString();
        }
        if (s.score > (existing.bestScore || 0)) {
          existing.bestScore = s.score;
        }
        userSessionsMap.set(cId, existing);
      }
    }

    return contests.map((c) => {
      const uData = userSessionsMap.get(c._id.toString());
      return {
        id: c._id.toString(),
        title: c.title,
        slug: c.slug,
        durationMinutes: c.durationMinutes,
        problemCount: c.problemIds ? c.problemIds.length : 0,
        originalEndTime: c.endTime.toISOString(),
        isEligibleForVirtual: true,
        userActiveSessionId: uData?.activeSessionId,
        userCompletedSessionCount: uData?.count || 0,
        bestScore: uData?.bestScore,
      };
    });
  }

  /**
   * Start a new virtual contest session for the authenticated player.
   */
  async startSession(userId: string, contestId: string): Promise<VirtualContestSessionDto> {
    const contest = await Contest.findById(contestId).lean();
    if (!contest || !contest.isPublished) {
      throw new NotFoundError("Contest not found");
    }

    const now = new Date();
    // Validate contest is ended
    if (!["ended", "settled"].includes(contest.status) || new Date(contest.endTime) > now) {
      throw new BadRequestError("Virtual participation is only permitted for past completed contests");
    }

    // Check for an already running session for this user and contest
    const existingActive = await VirtualContestSession.findOne({
      userId: new Types.ObjectId(userId),
      contestId: contest._id,
      status: "running",
    });

    if (existingActive) {
      if (new Date(existingActive.endTime) > now) {
        // Return existing active session
        return this.formatSessionDto(existingActive, contest.title, contest.slug);
      } else {
        // Auto-complete expired session
        existingActive.status = "completed";
        await existingActive.save();
      }
    }

    const durationMinutes = contest.durationMinutes || 120;
    const startTime = new Date();
    const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

    const session = await VirtualContestSession.create({
      userId: new Types.ObjectId(userId),
      contestId: contest._id,
      startTime,
      endTime,
      durationMinutes,
      status: "running",
      score: 0,
      penaltyMinutes: 0,
      solvedProblemIds: [],
      problemStats: new Map(),
    });

    return this.formatSessionDto(session, contest.title, contest.slug);
  }

  /**
   * Get virtual contest session by ID with server-authoritative timer.
   */
  async getSession(userId: string, sessionId: string): Promise<VirtualContestSessionDto> {
    const session = await VirtualContestSession.findById(sessionId);
    if (!session) {
      throw new NotFoundError("Virtual contest session not found");
    }

    if (session.userId.toString() !== userId) {
      throw new ForbiddenError("You are not authorized to view this virtual contest session");
    }

    const contest = await Contest.findById(session.contestId).select("title slug").lean();

    // Auto-complete if expired
    const now = new Date();
    if (session.status === "running" && now >= session.endTime) {
      session.status = "completed";
      await session.save();
    }

    // Sync session problem stats and score authoritatively from real submissions
    await this.syncSessionSubmissions(session);

    return this.formatSessionDto(session, contest?.title || "Contest", contest?.slug || "contest");
  }

  /**
   * Syncs virtual session problem stats and score directly from persisted submissions.
   */
  async syncSessionSubmissions(session: any): Promise<void> {
    const submissions = (await Submission.find({
      virtualSessionId: session._id,
    })
      .sort({ createdAt: 1 })
      .lean()) as any[];

    if (!submissions || submissions.length === 0) {
      return;
    }

    const problemStats = new Map<string, any>();
    const solvedProblemIds: Types.ObjectId[] = [];
    let totalScore = 0;
    let totalPenalty = 0;

    for (const sub of submissions) {
      const pKey = sub.problemId.toString();
      const current = problemStats.get(pKey) || {
        attempts: 0,
        solved: false,
        score: 0,
      };

      current.attempts += 1;

      if (sub.verdict === "accepted" && !current.solved) {
        current.solved = true;
        const minutesElapsed = Math.max(
          0,
          Math.floor((new Date(sub.createdAt).getTime() - new Date(session.startTime).getTime()) / 60000)
        );
        current.solvedAtMinutes = minutesElapsed;
        current.score = 100;
        solvedProblemIds.push(sub.problemId);
      }
      problemStats.set(pKey, current);
    }

    for (const [, pStat] of problemStats.entries()) {
      if (pStat.solved) {
        totalScore += pStat.score;
        totalPenalty += (pStat.solvedAtMinutes || 0) + (pStat.attempts - 1) * 20;
      }
    }

    session.problemStats = problemStats;
    session.solvedProblemIds = solvedProblemIds;
    session.score = totalScore;
    session.penaltyMinutes = totalPenalty;
    await session.save();
  }

  /**
   * Submit code in a virtual contest session.
   * Completely isolated: sets isVirtual: true and virtualSessionId.
   */
  async submitSolution(
    userId: string,
    sessionId: string,
    problemId: string,
    language: string,
    code: string
  ): Promise<{ submissionId: string; status: string }> {
    const session = await VirtualContestSession.findById(sessionId);
    if (!session) {
      throw new NotFoundError("Virtual contest session not found");
    }

    if (session.userId.toString() !== userId) {
      throw new ForbiddenError("You are not authorized to submit for this session");
    }

    const now = new Date();
    if (session.status !== "running" || now > session.endTime) {
      session.status = "completed";
      await session.save();
      throw new BadRequestError("Virtual contest session has ended. Submissions are no longer accepted.");
    }

    const contest = await Contest.findById(session.contestId).lean();
    if (!contest) {
      throw new NotFoundError("Contest not found");
    }

    const isProblemInContest = (contest.problemIds || []).some(
      (pid) => pid.toString() === problemId
    );
    if (!isProblemInContest) {
      throw new BadRequestError("Problem is not part of this contest");
    }

    // Persist isolated virtual submission
    const submission = await Submission.create({
      userId: new Types.ObjectId(userId),
      problemId: new Types.ObjectId(problemId),
      contestId: session.contestId,
      virtualSessionId: session._id,
      isVirtual: true,
      language,
      code,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 0,
      testCaseResults: [],
    });

    // Track attempt in session stats
    const pKey = problemId;
    const currentStats = session.problemStats.get(pKey) || {
      attempts: 0,
      solved: false,
      score: 0,
    };
    currentStats.attempts += 1;
    session.problemStats.set(pKey, currentStats);
    await session.save();

    // Queue for isolated sandbox judging
    try {
      await pushJudgeJob(submission._id.toString());
    } catch (err: any) {
      logger.error({ err: err?.message }, "Failed to push virtual submission to judge queue");
    }

    return { submissionId: submission._id.toString(), status: "queued" };
  }

  /**
   * Recalculates virtual score after a submission verdict is rendered.
   */
  async recordVerdict(submissionId: string): Promise<void> {
    const submission = (await Submission.findById(submissionId).lean()) as any;
    if (!submission || !submission.virtualSessionId || !submission.isVirtual) {
      return;
    }

    const session = await VirtualContestSession.findById(submission.virtualSessionId);
    if (!session) return;

    const pKey = submission.problemId.toString();
    const stats = session.problemStats.get(pKey) || {
      attempts: 1,
      solved: false,
      score: 0,
    };

    if (submission.verdict === "accepted" && !stats.solved) {
      stats.solved = true;
      const minutesElapsed = Math.max(
        0,
        Math.floor((new Date(submission.createdAt).getTime() - session.startTime.getTime()) / 60000)
      );
      stats.solvedAtMinutes = minutesElapsed;
      stats.score = 100; // Standard 100 points per problem

      session.problemStats.set(pKey, stats);

      if (!session.solvedProblemIds.some((id) => id.toString() === pKey)) {
        session.solvedProblemIds.push(submission.problemId);
      }

      // Recompute total score & penalties: penalty = minutesElapsed + (attempts - 1) * 20
      let totalScore = 0;
      let totalPenalty = 0;
      for (const [, pStat] of session.problemStats.entries()) {
        if (pStat.solved) {
          totalScore += pStat.score;
          totalPenalty += (pStat.solvedAtMinutes || 0) + (pStat.attempts - 1) * 20;
        }
      }

      session.score = totalScore;
      session.penaltyMinutes = totalPenalty;
      await session.save();
    }
  }

  /**
   * Finish or abandon a virtual session manually.
   */
  async finishSession(userId: string, sessionId: string): Promise<VirtualContestSessionDto> {
    const session = await VirtualContestSession.findById(sessionId);
    if (!session) {
      throw new NotFoundError("Session not found");
    }

    if (session.userId.toString() !== userId) {
      throw new ForbiddenError("Not authorized to finish this session");
    }

    session.status = "completed";
    await session.save();

    const contest = await Contest.findById(session.contestId).select("title slug").lean();
    return this.formatSessionDto(session, contest?.title || "Contest", contest?.slug || "contest");
  }

  /**
   * Get virtual standings for the contest, showing both virtual and past official ranks.
   */
  async getStandings(sessionId: string, currentUserId?: string): Promise<VirtualStandingsEntryDto[]> {
    const session = await VirtualContestSession.findById(sessionId).lean();
    if (!session) {
      throw new NotFoundError("Session not found");
    }

    const sessions = await VirtualContestSession.find({
      contestId: session.contestId,
      status: { $in: ["running", "completed"] },
    })
      .populate("userId", "username")
      .sort({ score: -1, penaltyMinutes: 1 })
      .lean();

    const standings: VirtualStandingsEntryDto[] = [];
    let rank = 1;

    for (const s of sessions) {
      const u = s.userId as any;
      standings.push({
        rank: rank++,
        userId: u?._id ? u._id.toString() : s.userId.toString(),
        username: u?.username || "Player",
        score: s.score || 0,
        penaltyMinutes: s.penaltyMinutes || 0,
        problemsSolved: s.solvedProblemIds ? s.solvedProblemIds.length : 0,
        isCurrentUser: currentUserId ? s.userId.toString() === currentUserId || (u?._id && u._id.toString() === currentUserId) : false,
        isVirtual: true,
        submissionCount: Object.values((s.problemStats || {}) as Record<string, any>).reduce((acc: number, p: any) => acc + (p?.attempts || 0), 0),
      });
    }

    return standings;
  }

  /**
   * Upsolving workflow: returns unsolved contest problems with status and review tracker.
   */
  async getUpsolvingSummary(userId: string, contestId: string): Promise<UpsolvingSummaryDto> {
    const contest = (await Contest.findById(contestId).lean()) as any;
    if (!contest) {
      throw new NotFoundError("Contest not found");
    }

    const problemIds = contest.problemIds || [];
    const problems = (await Problem.find({ _id: { $in: problemIds } }).lean()) as any[];

    // 1. Solved in contest (official or virtual)
    const contestAccepted = await Submission.find({
      userId: new Types.ObjectId(userId),
      contestId: contest._id,
      verdict: "accepted",
    }).distinct("problemId");
    const contestSolvedSet = new Set(contestAccepted.map((id) => id.toString()));

    // 2. Solved outside contest (practice mode)
    const practiceAccepted = await Submission.find({
      userId: new Types.ObjectId(userId),
      problemId: { $in: problemIds },
      verdict: "accepted",
      contestId: { $exists: false },
    }).distinct("problemId");
    const practiceSolvedSet = new Set(practiceAccepted.map((id) => id.toString()));

    // 3. User reviews
    const reviews = await UpsolvingReview.find({
      userId: new Types.ObjectId(userId),
      contestId: contest._id,
    }).lean();
    const reviewSet = new Set(reviews.map((r) => r.problemId.toString()));

    // 4. Attempts during contest
    const contestSubmissions = await Submission.find({
      userId: new Types.ObjectId(userId),
      contestId: contest._id,
    }).lean();

    const attemptsMap = new Map<string, number>();
    for (const sub of contestSubmissions) {
      const pId = sub.problemId.toString();
      attemptsMap.set(pId, (attemptsMap.get(pId) || 0) + 1);
    }

    let solvedCount = 0;
    let unsolvedCount = 0;
    let reviewedCount = 0;

    const upsolvingProblems: UpsolvingProblemDto[] = problems.map((prob) => {
      const pId = prob._id.toString();
      const isContestSolved = contestSolvedSet.has(pId);
      const isPracticeSolved = practiceSolvedSet.has(pId);
      const isReviewed = reviewSet.has(pId);

      let status: UpsolvingProblemDto["status"] = "unsolved";
      if (isContestSolved) {
        status = "solved_in_contest";
        solvedCount++;
      } else if (isPracticeSolved) {
        status = "solved_after";
        solvedCount++;
      } else if (isReviewed) {
        status = "reviewed";
        reviewedCount++;
        unsolvedCount++;
      } else {
        unsolvedCount++;
      }

      return {
        problemId: pId,
        title: prob.title,
        slug: prob.slug,
        difficulty: prob.difficulty,
        tags: prob.tags || [],
        status,
        attemptsDuringContest: attemptsMap.get(pId) || 0,
        isReviewed,
      };
    });

    return {
      contestId: contest._id.toString(),
      contestTitle: contest.title,
      contestSlug: contest.slug,
      totalProblems: problems.length,
      solvedCount,
      unsolvedCount,
      reviewedCount,
      problems: upsolvingProblems,
    };
  }

  /**
   * Mark problem as reviewed in the upsolving tracker.
   */
  async markProblemReviewed(userId: string, contestId: string, problemId: string): Promise<{ success: boolean }> {
    await UpsolvingReview.findOneAndUpdate(
      {
        userId: new Types.ObjectId(userId),
        contestId: new Types.ObjectId(contestId),
        problemId: new Types.ObjectId(problemId),
      },
      {
        $set: { isReviewed: true, reviewedAt: new Date() },
      },
      { upsert: true, new: true }
    );
    return { success: true };
  }

  private formatSessionDto(
    session: any,
    contestTitle: string,
    contestSlug: string
  ): VirtualContestSessionDto {
    const now = Date.now();
    const endMs = new Date(session.endTime).getTime();
    const remainingSeconds = session.status === "running" ? Math.max(0, Math.floor((endMs - now) / 1000)) : 0;

    const statsObj: Record<string, any> = {};
    if (session.problemStats instanceof Map) {
      for (const [k, v] of session.problemStats.entries()) {
        statsObj[k] = v;
      }
    } else if (session.problemStats && typeof session.problemStats === "object") {
      Object.assign(statsObj, session.problemStats);
    }

    return {
      id: session._id.toString(),
      userId: session.userId.toString(),
      contestId: session.contestId.toString(),
      contestTitle,
      contestSlug,
      durationMinutes: session.durationMinutes,
      startTime: new Date(session.startTime).toISOString(),
      endTime: new Date(session.endTime).toISOString(),
      remainingSeconds,
      status: session.status,
      score: session.score || 0,
      penaltyMinutes: session.penaltyMinutes || 0,
      solvedProblemIds: (session.solvedProblemIds || []).map((id: any) => id.toString()),
      problemStats: statsObj,
      createdAt: session.createdAt ? new Date(session.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: session.updatedAt ? new Date(session.updatedAt).toISOString() : new Date().toISOString(),
    };
  }
}
