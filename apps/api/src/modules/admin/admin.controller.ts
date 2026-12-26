import { Request, Response, NextFunction } from "express";
import { User } from "../auth/models/user.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Contest } from "../contests/models/contest.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { UserKyc } from "../auth/models/user-kyc.model.js";
import { AdminAuditLog } from "./models/audit-log.model.js";
import { pushJudgeJob } from "../../config/redis.js";
import { NotFoundError, BadRequestError, ForbiddenError, UnauthorizedError } from "../../middleware/error-handler.js";
import { TypingRewardsService } from "../typing-rewards/typing-rewards.service.js";
import { UpdateRewardConfigSchema, ReviewRedemptionSchema } from "@skillhill/contracts";
import { escapeRegex } from "../../utils/sanitize.utils.js";

const rewardsService = new TypingRewardsService();

export class AdminController {
  /**
   * Helper to write audit log entries safely
   */
  private async audit(
    req: Request,
    action: string,
    targetType: "problem" | "contest" | "user" | "submission" | "kyc" | "system",
    targetId?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      if (req.user) {
        await AdminAuditLog.create({
          adminId: req.user.id,
          adminEmail: req.user.email,
          action,
          targetType,
          targetId,
          metadata,
          ip: req.ip || req.socket.remoteAddress,
        });
      }
    } catch {
      // Do not block primary operation if audit writing fails
    }
  }

  /**
   * GET /api/admin/stats
   * Comprehensive live dashboard metrics
   */
  async getSystemStats(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [
        userCount,
        problemCount,
        submissionCount,
        acceptedSubmissionCount,
        activeContestCount,
        upcomingContestCount,
        completedContestCount,
        pendingKycCount,
        recentSubmissions,
        recentActivity,
      ] = await Promise.all([
        User.countDocuments({ deletedAt: null }),
        Problem.countDocuments(),
        Submission.countDocuments(),
        Submission.countDocuments({ verdict: "accepted" }),
        Contest.countDocuments({ status: "live" }),
        Contest.countDocuments({ status: { $in: ["upcoming", "registration_open"] } }),
        Contest.countDocuments({ status: { $in: ["ended", "settled"] } }),
        UserKyc.countDocuments({ status: "pending" }),
        Submission.find()
          .sort({ createdAt: -1 })
          .limit(6)
          .populate("userId", "username email firstName lastName")
          .populate("problemId", "title slug difficulty")
          .lean()
          .exec(),
        AdminAuditLog.find()
          .sort({ createdAt: -1 })
          .limit(6)
          .lean()
          .exec(),
      ]);

      const acceptanceRate =
        submissionCount > 0 ? Math.round((acceptedSubmissionCount / submissionCount) * 100) : 0;

      res.status(200).json({
        success: true,
        data: {
          userCount,
          problemCount,
          submissionCount,
          acceptedSubmissionCount,
          acceptanceRate,
          activeContestCount,
          upcomingContestCount,
          completedContestCount,
          contestCount: activeContestCount + upcomingContestCount + completedContestCount,
          pendingKycCount,
          gatewayStatus: "online",
          paymentsEnabled: false,
          recentSubmissions,
          recentActivity,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  // ==========================================
  // PROBLEM MANAGEMENT
  // ==========================================

  /**
   * GET /api/admin/problems
   */
  async listAllProblems(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { search, difficulty, isPublished } = req.query;
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 20));

      const filter: Record<string, any> = {};
      if (difficulty) filter.difficulty = difficulty;
      if (isPublished !== undefined) filter.isPublished = isPublished === "true";
      const escapedSearch = escapeRegex(search);
      if (escapedSearch) {
        filter.$or = [
          { title: { $regex: escapedSearch, $options: "i" } },
          { slug: { $regex: escapedSearch, $options: "i" } },
          { tags: { $in: [new RegExp(escapedSearch, "i")] } },
        ];
      }

      const total = await Problem.countDocuments(filter);
      const problems = await Problem.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec();

      res.status(200).json({
        success: true,
        data: problems,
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
   * GET /api/admin/problems/:id
   * Returns full problem including private/hidden test cases for authorized administrators
   */
  async getProblem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const problem = await Problem.findById(id).lean().exec();
      if (!problem) {
        throw new NotFoundError("Problem not found");
      }
      res.status(200).json({ success: true, data: problem });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/problems
   */
  async createProblem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const {
        title,
        slug,
        description,
        difficulty,
        tags,
        inputFormat,
        outputFormat,
        constraints,
        timeLimitMs,
        memoryLimitMb,
        testCases,
        starterTemplates,
        isPublished,
      } = req.body;

      if (!title || !description) {
        throw new BadRequestError("Title and description are required");
      }

      const generatedSlug = (slug || title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

      const problem = await Problem.create({
        title,
        slug: generatedSlug,
        description,
        difficulty: difficulty || "medium",
        tags: Array.isArray(tags) ? tags : [],
        inputFormat: inputFormat || "",
        outputFormat: outputFormat || "",
        constraints: constraints || "",
        timeLimitMs: timeLimitMs || 2000,
        memoryLimitMb: memoryLimitMb || 256,
        testCases: Array.isArray(testCases) ? testCases : [],
        starterTemplates: starterTemplates || {},
        authorId: req.user?.id,
        isPublished: isPublished !== false,
      });

      await this.audit(req, "problem.create", "problem", problem._id.toString(), {
        title: problem.title,
        slug: problem.slug,
        difficulty: problem.difficulty,
        testCaseCount: (problem.testCases || []).length,
      });

      res.status(201).json({ success: true, data: problem });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PUT /api/admin/problems/:id
   */
  async updateProblem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const problem = await Problem.findByIdAndUpdate(id, req.body, { new: true }).exec();
      if (!problem) {
        throw new NotFoundError("Problem not found");
      }

      await this.audit(req, "problem.update", "problem", problem._id.toString(), {
        title: problem.title,
        difficulty: problem.difficulty,
        isPublished: problem.isPublished,
      });

      res.status(200).json({ success: true, data: problem });
    } catch (err) {
      next(err);
    }
  }

  /**
   * DELETE /api/admin/problems/:id
   */
  async deleteProblem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const problem = await Problem.findByIdAndDelete(id).exec();
      if (!problem) {
        throw new NotFoundError("Problem not found");
      }

      await this.audit(req, "problem.delete", "problem", id, {
        title: problem.title,
        slug: problem.slug,
      });

      res.status(200).json({ success: true, message: "Problem deleted successfully" });
    } catch (err) {
      next(err);
    }
  }

  // ==========================================
  // CONTEST MANAGEMENT
  // ==========================================

  /**
   * GET /api/admin/contests
   */
  async listAllContests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { search, status } = req.query;
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 20));

      const filter: Record<string, any> = {};
      if (status && status !== "all") filter.status = status;
      const escapedSearch = escapeRegex(search);
      if (escapedSearch) {
        filter.$or = [
          { title: { $regex: escapedSearch, $options: "i" } },
          { slug: { $regex: escapedSearch, $options: "i" } },
        ];
      }

      const total = await Contest.countDocuments(filter);
      const contests = await Contest.find(filter)
        .sort({ startTime: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec();

      res.status(200).json({
        success: true,
        data: contests,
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
   * GET /api/admin/contests/:id
   */
  async getContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const contest = await Contest.findById(id)
        .populate("problemIds", "title slug difficulty")
        .populate("registeredUserIds", "username email firstName lastName")
        .lean()
        .exec();

      if (!contest) {
        throw new NotFoundError("Contest not found");
      }

      res.status(200).json({ success: true, data: contest });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/contests
   */
  async createContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const {
        title,
        slug,
        description,
        rules,
        status,
        startTime,
        endTime,
        durationMinutes,
        entryFeePaise,
        prizePoolPaise,
        problemIds,
        isPublished,
      } = req.body;

      if (!title || !startTime || !endTime) {
        throw new BadRequestError("Title, start time, and end time are required");
      }

      const generatedSlug = (slug || title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

      const contest = await Contest.create({
        title,
        slug: generatedSlug,
        description: description || "",
        rules: rules || undefined,
        status: status || "upcoming",
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        durationMinutes: durationMinutes || 120,
        entryFeePaise: entryFeePaise || 0,
        prizePoolPaise: prizePoolPaise || 0,
        problemIds: Array.isArray(problemIds) ? problemIds : [],
        isPublished: isPublished !== false,
      });

      await this.audit(req, "contest.create", "contest", contest._id.toString(), {
        title: contest.title,
        slug: contest.slug,
        status: contest.status,
      });

      res.status(201).json({ success: true, data: contest });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PUT /api/admin/contests/:id
   */
  async updateContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const contest = await Contest.findByIdAndUpdate(id, req.body, { new: true }).exec();
      if (!contest) {
        throw new NotFoundError("Contest not found");
      }

      await this.audit(req, "contest.update", "contest", contest._id.toString(), {
        title: contest.title,
        status: contest.status,
      });

      res.status(200).json({ success: true, data: contest });
    } catch (err) {
      next(err);
    }
  }

  /**
   * DELETE /api/admin/contests/:id
   */
  async deleteContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const contest = await Contest.findByIdAndDelete(id).exec();
      if (!contest) {
        throw new NotFoundError("Contest not found");
      }

      await this.audit(req, "contest.delete", "contest", id, {
        title: contest.title,
        slug: contest.slug,
      });

      res.status(200).json({ success: true, message: "Contest deleted successfully" });
    } catch (err) {
      next(err);
    }
  }

  // ==========================================
  // SUBMISSION MONITORING
  // ==========================================

  /**
   * GET /api/admin/submissions
   * Global submission feed with filters and execution details
   */
  async listSubmissions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { verdict, language, problemId, contestId } = req.query;
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 20));

      const filter: Record<string, any> = {};
      if (verdict && verdict !== "all") filter.verdict = verdict;
      if (language && language !== "all") filter.language = language;
      if (problemId) filter.problemId = problemId;
      if (contestId) filter.contestId = contestId;

      const total = await Submission.countDocuments(filter);
      const submissions = await Submission.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("userId", "username email firstName lastName")
        .populate("problemId", "title slug difficulty")
        .lean()
        .exec();

      res.status(200).json({
        success: true,
        data: submissions,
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
   * GET /api/admin/submissions/:id
   * Admin view of a submission including source code and full test details
   */
  async getSubmissionDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const submission = await Submission.findById(id)
        .populate("userId", "username email firstName lastName")
        .populate("problemId", "title slug difficulty timeLimitMs memoryLimitMb")
        .lean()
        .exec();

      if (!submission) {
        throw new NotFoundError("Submission not found");
      }

      res.status(200).json({ success: true, data: submission });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/submissions/:id/rejudge
   * Re-queues an existing submission for evaluation in judge-worker
   */
  async rejudgeSubmission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const submission = await Submission.findByIdAndUpdate(
        id,
        {
          $set: {
            verdict: "queued",
            executionTimeMs: 0,
            memoryUsedMb: 0,
            passedTestCases: 0,
            compilationError: undefined,
            testCaseResults: [],
          },
        },
        { new: true }
      ).exec();

      if (!submission) {
        throw new NotFoundError("Submission not found");
      }

      // Dispatch to judge queue
      await pushJudgeJob(submission._id.toString());

      await this.audit(req, "submission.rejudge", "submission", id, {
        problemId: submission.problemId.toString(),
        userId: submission.userId.toString(),
      });

      res.status(200).json({
        success: true,
        message: "Submission re-queued for judging",
        data: submission,
      });
    } catch (err) {
      next(err);
    }
  }

  // ==========================================
  // USER MODERATION
  // ==========================================

  /**
   * GET /api/admin/users
   */
  async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { search, role, status } = req.query;
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 20));

      const filter: Record<string, any> = { deletedAt: null };

      if (role && role !== "all") filter.role = role;
      if (status && status !== "all") filter.accountStatus = status;
      const escapedSearch = escapeRegex(search);
      if (escapedSearch) {
        filter.$or = [
          { email: { $regex: escapedSearch, $options: "i" } },
          { username: { $regex: escapedSearch, $options: "i" } },
          { firstName: { $regex: escapedSearch, $options: "i" } },
          { lastName: { $regex: escapedSearch, $options: "i" } },
        ];
      }

      const total = await User.countDocuments(filter);
      const users = await User.find(filter)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec();

      res.status(200).json({
        success: true,
        data: users,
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
   * GET /api/admin/users/:id
   */
  async getUserDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const user = await User.findById(id).select("-password").lean().exec();
      if (!user) {
        throw new NotFoundError("User not found");
      }

      const [submissionCount, solvedCount] = await Promise.all([
        Submission.countDocuments({ userId: id }),
        Submission.countDocuments({ userId: id, verdict: "accepted" }),
      ]);

      res.status(200).json({
        success: true,
        data: {
          ...user,
          stats: {
            submissionCount,
            solvedCount,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /api/admin/users/:id/status
   */
  async updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (!["active", "flagged", "banned"].includes(status)) {
        throw new BadRequestError("Invalid account status. Allowed: active, flagged, banned");
      }

      // Self-protection guardrail: administrators cannot ban their own account
      if (req.user?.id === id && status === "banned") {
        throw new BadRequestError("Administrators cannot ban their own active account");
      }

      const user = await User.findByIdAndUpdate(
        id,
        { accountStatus: status },
        { new: true }
      ).select("-password");

      if (!user) {
        throw new NotFoundError("User not found");
      }

      await this.audit(req, "user.status_update", "user", id, {
        targetEmail: user.email,
        newStatus: status,
      });

      res.status(200).json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /api/admin/users/:id/role
   */
  async updateUserRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { role } = req.body;

      if (!["player", "admin"].includes(role)) {
        throw new BadRequestError("Invalid role. Allowed: player, admin");
      }

      // Self-protection guardrail: administrators cannot demote their own account
      if (req.user?.id === id && role !== "admin") {
        throw new BadRequestError("Administrators cannot revoke their own administrator role");
      }

      const user = await User.findByIdAndUpdate(
        id,
        { role },
        { new: true }
      ).select("-password");

      if (!user) {
        throw new NotFoundError("User not found");
      }

      await this.audit(req, "user.role_update", "user", id, {
        targetEmail: user.email,
        newRole: role,
      });

      res.status(200).json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  }

  // ==========================================
  // KYC REVIEW QUEUE
  // ==========================================

  /**
   * GET /api/admin/kyc/pending
   */
  async listPendingKyc(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const pendingList = await UserKyc.find({ status: "pending" })
        .populate("userId", "firstName lastName email username")
        .sort({ createdAt: 1 })
        .lean()
        .exec();

      res.status(200).json({ success: true, data: pendingList });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /api/admin/kyc/:id/review
   */
  async reviewKyc(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, rejectionReason } = req.body;

      if (!["verified", "rejected"].includes(status)) {
        throw new BadRequestError("Invalid review status. Allowed: verified, rejected");
      }

      const kyc = await UserKyc.findByIdAndUpdate(
        id,
        {
          status,
          rejectionReason: status === "rejected" ? rejectionReason : undefined,
          reviewedAt: new Date(),
          reviewedBy: req.user?.id,
        },
        { new: true }
      ).exec();

      if (!kyc) {
        throw new NotFoundError("KYC record not found");
      }

      await this.audit(req, "kyc.review", "kyc", id, {
        userId: kyc.userId.toString(),
        status,
        rejectionReason,
      });

      res.status(200).json({ success: true, data: kyc });
    } catch (err) {
      next(err);
    }
  }

  // ==========================================
  // AUDIT TRAIL STREAM
  // ==========================================

  /**
   * GET /api/admin/audit
   */
  async listAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 30));

      const total = await AdminAuditLog.countDocuments();
      const logs = await AdminAuditLog.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec();

      res.status(200).json({
        success: true,
        data: logs,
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

  // ==========================================
  // Typing Speed Rewards & Payout Controls
  // ==========================================

  /**
   * GET /api/admin/rewards/config
   * View active conversion tiers and point earning rules.
   */
  async getRewardConfig(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const config = await rewardsService.getAdminConfig();
      res.status(200).json({
        success: true,
        data: config,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PUT /api/admin/rewards/config
   * Save a new versioned reward conversion schedule with server-side validation.
   */
  async updateRewardConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Administrator authentication required");
      }

      const parseResult = UpdateRewardConfigSchema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError(
          `Invalid reward configuration: ${parseResult.error.errors.map((e) => e.message).join(", ")}`
        );
      }

      const updated = await rewardsService.updateAdminConfig(
        req.user.id,
        req.user.email,
        parseResult.data,
        req.body.changeReason,
        req.ip || req.socket.remoteAddress
      );

      res.status(200).json({
        success: true,
        data: updated,
        message: `Reward configuration successfully updated to Version ${updated.version}`,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/admin/rewards/redemptions
   * List paginated redemption requests across all players.
   */
  async listRedemptions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 15;
      const status = req.query.status as string | undefined;

      const result = await rewardsService.listAdminRedemptions({ status, page, limit });

      res.status(200).json({
        success: true,
        data: result.data,
        pagination: {
          page: Math.max(1, page),
          limit: Math.max(1, Math.min(50, limit)),
          total: result.total,
          totalPages: result.totalPages,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /api/admin/rewards/redemptions/:id
   * Review redemption request: approve, reject (with automatic point refund), or record external manual payout.
   */
  async reviewRedemption(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Administrator authentication required");
      }

      const parseResult = ReviewRedemptionSchema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError(
          `Invalid redemption review payload: ${parseResult.error.errors.map((e) => e.message).join(", ")}`
        );
      }

      const updated = await rewardsService.reviewAdminRedemption(
        req.user.id,
        req.user.email,
        req.params.id,
        parseResult.data,
        req.ip || req.socket.remoteAddress
      );

      res.status(200).json({
        success: true,
        data: updated,
        message: `Redemption request status updated to '${updated.status}'`,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/admin/rewards/ledger
   * Stream paginated immutable reward ledger entries across all users.
   */
  async listRewardLedger(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 25;
      const userId = req.query.userId as string | undefined;
      const type = req.query.type as string | undefined;

      const result = await rewardsService.listAdminLedger({ userId, type, page, limit });

      res.status(200).json({
        success: true,
        data: result.data,
        pagination: {
          page: Math.max(1, page),
          limit: Math.max(1, Math.min(50, limit)),
          total: result.total,
          totalPages: result.totalPages,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

