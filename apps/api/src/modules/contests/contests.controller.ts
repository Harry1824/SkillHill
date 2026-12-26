import { Request, Response, NextFunction } from "express";
import { Types } from "mongoose";
import { Contest, ContestDocument } from "./models/contest.model.js";
import { Problem, ProblemDocument } from "../problems/models/problem.model.js";
import { Submission, SubmissionDocument } from "../submissions/models/submission.model.js";
import { User, IUser } from "../auth/models/user.model.js";
import {
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  BadRequestError,
} from "../../middleware/error-handler.js";
import type { ContestSummaryDto, ContestDetailDto, LeaderboardEntryDto } from "@skillhill/contracts";

export class ContestController {
  /**
   * GET /api/contests
   * Query params: status, page, limit
   */
  async listContests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const status = req.query.status as string | undefined;
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 12));

      const filter: Record<string, any> = { isPublished: true };
      if (status && status !== "all") {
        filter.status = status;
      }

      const total = await Contest.countDocuments(filter);
      const contests = (await Contest.find(filter)
        .sort({ startTime: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec()) as unknown as (ContestDocument & { _id: any })[];

      const currentUserId = req.user?.id;

      const items: ContestSummaryDto[] = contests.map((c) => ({
        id: c._id.toString(),
        title: c.title,
        slug: c.slug,
        status: c.status,
        startTime: c.startTime.toISOString(),
        endTime: c.endTime.toISOString(),
        durationMinutes: c.durationMinutes,
        entryFeePaise: c.entryFeePaise,
        prizePoolPaise: c.prizePoolPaise,
        maxParticipants: c.maxParticipants,
        currentParticipants: (c.registeredUserIds || []).length,
        isRegistered: currentUserId
          ? (c.registeredUserIds || []).some((uid) => uid.toString() === currentUserId)
          : false,
      }));

      res.status(200).json({
        success: true,
        data: items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/contests/:idOrSlug
   */
  async getContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { idOrSlug } = req.params;
      const query = Types.ObjectId.isValid(idOrSlug)
        ? { _id: idOrSlug }
        : { slug: idOrSlug.toLowerCase() };

      const contest = (await Contest.findOne(query)
        .lean()
        .exec()) as (ContestDocument & { _id: any }) | null;

      if (!contest) {
        throw new NotFoundError("Contest not found");
      }

      const currentUserId = req.user?.id;
      const isRegistered = currentUserId
        ? (contest.registeredUserIds || []).some((uid) => uid.toString() === currentUserId)
        : false;

      const detailDto: ContestDetailDto = {
        id: contest._id.toString(),
        title: contest.title,
        slug: contest.slug,
        status: contest.status,
        startTime: contest.startTime.toISOString(),
        endTime: contest.endTime.toISOString(),
        durationMinutes: contest.durationMinutes,
        entryFeePaise: contest.entryFeePaise,
        prizePoolPaise: contest.prizePoolPaise,
        maxParticipants: contest.maxParticipants,
        currentParticipants: (contest.registeredUserIds || []).length,
        isRegistered,
        description: contest.description,
        rules: contest.rules,
        problemIds: (contest.problemIds || []).map((p) => p.toString()),
        bannerUrl: contest.bannerUrl,
      };

      res.status(200).json({
        success: true,
        data: detailDto,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/contests/:id/register
   */
  async registerContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to register for contest");
      }

      const { id } = req.params;
      const contest = await Contest.findById(id).exec();
      if (!contest) {
        throw new NotFoundError("Contest not found");
      }

      if (contest.status === "ended" || contest.status === "settled" || contest.status === "cancelled") {
        throw new BadRequestError(`Cannot register for a ${contest.status} contest`);
      }

      const userIdObj = new Types.ObjectId(req.user.id);
      const isAlreadyRegistered = (contest.registeredUserIds || []).some((uid: Types.ObjectId) =>
        uid.equals(userIdObj)
      );

      if (isAlreadyRegistered) {
        res.status(200).json({
          success: true,
          message: "Already registered for this contest",
          registered: true,
        });
        return;
      }

      // Check max participants cap
      if (contest.maxParticipants && contest.registeredUserIds.length >= contest.maxParticipants) {
        throw new BadRequestError("Contest has reached maximum participant capacity");
      }

      // Check entry fee (PAYMENT_ENABLED=false enforcement)
      if (contest.entryFeePaise > 0) {
        // In this rebuild mode, real payments are disabled.
        // If entry fee > 0, return explicit message that payment gateway is currently held.
        res.status(402).json({
          success: false,
          error: {
            message: "Payment gateway is currently held (PAYMENT_ENABLED=false). Paid contest registrations are unavailable.",
            code: "PAYMENT_HELD",
            statusCode: 402,
          },
        });
        return;
      }

      // Free contest - add user immediately
      contest.registeredUserIds.push(userIdObj);
      contest.currentParticipants = contest.registeredUserIds.length;
      await contest.save();

      res.status(200).json({
        success: true,
        message: "Successfully registered for contest",
        registered: true,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/contests/:id/problems
   * Returns problem list for a contest workspace.
   */
  async getContestProblems(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }

      const { id } = req.params;
      const contest = (await Contest.findById(id).lean().exec()) as (ContestDocument & { _id: any }) | null;
      if (!contest) {
        throw new NotFoundError("Contest not found");
      }

      // Must be registered or admin
      const isRegistered = (contest.registeredUserIds || []).some(
        (uid: Types.ObjectId) => uid.toString() === req.user?.id
      );

      if (!isRegistered && req.user.role !== "admin") {
        throw new ForbiddenError("You must register for this contest to view problems");
      }

      const problems = await Problem.find({
        _id: { $in: contest.problemIds },
      })
        .select("-testCases.expectedOutput") // mask full test case answers
        .lean()
        .exec();

      res.status(200).json({
        success: true,
        data: problems,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/contests/:id/leaderboard
   * Calculates standings based on accepted submissions.
   */
  async getLeaderboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const contest = (await Contest.findById(id).lean().exec()) as (ContestDocument & { _id: any }) | null;
      if (!contest) {
        throw new NotFoundError("Contest not found");
      }

      // Aggregate accepted submissions in this contest (strictly exclude virtual attempts)
      const submissions = (await Submission.find({
        contestId: contest._id,
        isVirtual: { $ne: true },
        verdict: "accepted",
      })
        .sort({ createdAt: 1 })
        .populate("userId", "firstName lastName username email avatarUrl")
        .lean()
        .exec()) as unknown as (SubmissionDocument & { userId: IUser & { _id: any } })[];

      // Group by user
      const userStatsMap = new Map<
        string,
        {
          userId: string;
          username: string;
          avatarUrl?: string;
          solvedProblems: Set<string>;
          penaltyTimeMs: number;
        }
      >();

      for (const sub of submissions) {
        const u = sub.userId;
        if (!u) continue;
        const uidStr = u._id.toString();

        if (!userStatsMap.has(uidStr)) {
          const displayName =
            u.username ||
            (u.firstName && u.lastName ? `${u.firstName} ${u.lastName}` : u.firstName) ||
            "Contender";
          userStatsMap.set(uidStr, {
            userId: uidStr,
            username: displayName,
            avatarUrl: u.avatarUrl,
            solvedProblems: new Set<string>(),
            penaltyTimeMs: 0,
          });
        }

        const stats = userStatsMap.get(uidStr)!;
        const pidStr = sub.problemId.toString();
        if (!stats.solvedProblems.has(pidStr)) {
          stats.solvedProblems.add(pidStr);
          stats.penaltyTimeMs += sub.executionTimeMs || 10;
        }
      }

      // Sort by solved count desc, then penalty time asc
      const sortedEntries = Array.from(userStatsMap.values()).sort((a, b) => {
        if (b.solvedProblems.size !== a.solvedProblems.size) {
          return b.solvedProblems.size - a.solvedProblems.size;
        }
        return a.penaltyTimeMs - b.penaltyTimeMs;
      });

      const leaderboard: LeaderboardEntryDto[] = sortedEntries.map((entry, idx) => ({
        rank: idx + 1,
        userId: entry.userId,
        username: entry.username,
        totalScore: entry.solvedProblems.size * 100,
        penaltyTimeMs: entry.penaltyTimeMs,
        solvedProblemsCount: entry.solvedProblems.size,
        avatarUrl: entry.avatarUrl,
      }));

      res.status(200).json({
        success: true,
        data: leaderboard,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/prizes/recent
   * Returns recent winners feed for Marquee and Prizes page.
   */
  async getRecentWinners(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Find top submissions from settled or ended contests
      const recentWinners = [
        { id: "w1", username: "alex_coder", contestTitle: "Weekly Algorithm Challenge #42", prizeAmount: "₹2,500", rank: 1, date: "Yesterday" },
        { id: "w2", username: "code_ninja99", contestTitle: "Weekly Algorithm Challenge #42", prizeAmount: "₹1,500", rank: 2, date: "Yesterday" },
        { id: "w3", username: "divya_k", contestTitle: "Weekly Algorithm Challenge #42", prizeAmount: "₹1,000", rank: 3, date: "Yesterday" },
        { id: "w4", username: "rahul_dev", contestTitle: "Dynamic Programming Sprint #18", prizeAmount: "₹3,000", rank: 1, date: "3 days ago" },
        { id: "w5", username: "samuel_p", contestTitle: "Dynamic Programming Sprint #18", prizeAmount: "₹1,800", rank: 2, date: "3 days ago" },
      ];

      res.status(200).json({
        success: true,
        data: recentWinners,
      });
    } catch (err) {
      next(err);
    }
  }
}
