import { spawnSync } from "child_process";
import { Request, Response, NextFunction } from "express";
import { Types } from "mongoose";
import { SubmitCodeRequestSchema, RunCodeRequestSchema } from "@skillhill/contracts";
import { Submission, SubmissionDocument } from "./models/submission.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Contest } from "../contests/models/contest.model.js";
import { JudgeService } from "./services/judge.service.js";
import { pushJudgeJob } from "../../config/redis.js";
import {
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  BadRequestError,
} from "../../middleware/error-handler.js";
import { getEnv } from "../../config/env.js";

const judgeService = new JudgeService();
const ALLOWED_LANGUAGES = ["python", "javascript", "typescript", "java", "cpp"];

function checkLanguageAvailability(language: string): void {
  if (language === "cpp") {
    try {
      const res = spawnSync("g++", ["--version"]);
      if (res.status !== 0 || res.error) {
        throw new BadRequestError(
          "Programming language 'cpp' is currently unavailable: C++ compiler toolchain (g++) is not installed in this execution environment."
        );
      }
    } catch {
      throw new BadRequestError(
        "Programming language 'cpp' is currently unavailable: C++ compiler toolchain (g++) is not installed in this execution environment."
      );
    }
  }
}

export class SubmissionController {
  /**
   * POST /api/submissions/run
   * Ephemeral test execution against sample cases.
   */
  async runCode(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to run code");
      }

      const env = getEnv();
      if (env.CODE_EXECUTION_ENABLED === false) {
        throw new BadRequestError(
          "Live code execution is currently unavailable in this deployment because the sandboxed judge worker is not deployed."
        );
      }

      const input = RunCodeRequestSchema.parse(req.body);
      checkLanguageAvailability(input.language);

      const result = await judgeService.runSample(
        input.problemId,
        input.language,
        input.code,
        input.customInput
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/submissions
   * Persistent submission creation and decoupled judge-worker job dispatch.
   * User submissions are NEVER executed inside the Express API process.
   */
  async submitCode(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to submit solution");
      }

      const env = getEnv();
      if (env.CODE_EXECUTION_ENABLED === false) {
        throw new BadRequestError(
          "Live code submission and judging is currently unavailable in this deployment because the sandboxed judge worker is not deployed."
        );
      }

      const input = SubmitCodeRequestSchema.parse(req.body);

      if (!ALLOWED_LANGUAGES.includes(input.language)) {
        throw new BadRequestError(`Unsupported programming language: ${input.language}`);
      }

      checkLanguageAvailability(input.language);

      const problem = await Problem.findById(input.problemId).exec();
      if (!problem) {
        throw new NotFoundError("Problem not found");
      }

      if (!problem.isPublished && req.user.role !== "admin") {
        throw new ForbiddenError("Submissions are not permitted for this unpublished problem");
      }

      // Contest validation rules
      if (input.contestId) {
        const contest = await Contest.findById(input.contestId).exec();
        if (!contest) {
          throw new NotFoundError("Referenced contest not found");
        }

        const now = new Date();
        const isLive =
          contest.status === "live" ||
          (now >= contest.startTime &&
            now <= contest.endTime &&
            contest.status !== "cancelled" &&
            contest.status !== "ended" &&
            contest.status !== "settled");

        if (!isLive && req.user.role !== "admin") {
          throw new BadRequestError(
            `Submissions are not permitted. Contest is currently ${contest.status}`
          );
        }

        const isRegistered = (contest.registeredUserIds || []).some(
          (uid: any) => uid.toString() === req.user!.id
        );
        if (!isRegistered && req.user.role !== "admin") {
          throw new ForbiddenError("You must be registered for this contest to submit solutions");
        }

        const problemBelongs = (contest.problemIds || []).some(
          (pid: any) => pid.toString() === problem._id.toString()
        );
        if (!problemBelongs) {
          throw new BadRequestError("This problem does not belong to the specified contest");
        }
      }

      const submission = await Submission.create({
        userId: req.user.id,
        problemId: problem._id,
        contestId: input.contestId || undefined,
        language: input.language,
        code: input.code,
        verdict: "queued",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        passedTestCases: 0,
        totalTestCases: (problem.testCases || []).length,
      });

      // Dispatch to judge worker via Redis queue (with fallback to MongoDB queued polling)
      await pushJudgeJob(submission._id.toString());

      res.status(201).json({
        success: true,
        data: {
          id: submission._id.toString(),
          userId: submission.userId.toString(),
          problemId: submission.problemId.toString(),
          contestId: submission.contestId ? submission.contestId.toString() : undefined,
          language: submission.language,
          verdict: submission.verdict,
          executionTimeMs: submission.executionTimeMs,
          memoryUsedMb: submission.memoryUsedMb,
          passedTestCases: submission.passedTestCases,
          totalTestCases: submission.totalTestCases,
          createdAt: submission.createdAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/submissions/:id
   * Retrieves submission status. Enforces privacy:
   * - Restricts access to submission owner or admin.
   * - Masks hidden test case outputs/answers/errors from response.
   */
  async getSubmission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }

      const { id } = req.params;
      const submission = (await Submission.findById(id).exec()) as SubmissionDocument | null;

      if (!submission) {
        throw new NotFoundError("Submission not found");
      }

      // Enforce ownership unless staff admin
      if (submission.userId.toString() !== req.user.id && req.user.role !== "admin") {
        throw new ForbiddenError("Access to this submission is forbidden");
      }

      // Mask hidden test case actual/expected output and errors
      const sanitizedTestCases = (submission.testCaseResults || []).map((tc) => {
        if (tc.isSample) {
          return {
            testCaseIndex: tc.testCaseIndex,
            isSample: true,
            passed: tc.passed,
            actualOutput: tc.actualOutput,
            expectedOutput: tc.expectedOutput,
            executionTimeMs: tc.executionTimeMs,
            memoryUsedMb: tc.memoryUsedMb,
            error: tc.error,
          };
        }
        return {
          testCaseIndex: tc.testCaseIndex,
          isSample: false,
          passed: tc.passed,
          executionTimeMs: tc.executionTimeMs,
          memoryUsedMb: tc.memoryUsedMb,
        };
      });

      res.status(200).json({
        success: true,
        data: {
          id: submission._id.toString(),
          userId: submission.userId.toString(),
          problemId: submission.problemId.toString(),
          contestId: submission.contestId ? submission.contestId.toString() : undefined,
          language: submission.language,
          verdict: submission.verdict,
          executionTimeMs: submission.executionTimeMs,
          memoryUsedMb: submission.memoryUsedMb,
          passedTestCases: submission.passedTestCases,
          totalTestCases: submission.totalTestCases,
          compilationError: submission.compilationError,
          testCaseResults: sanitizedTestCases,
          createdAt: submission.createdAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/submissions/problem/:problemId
   */
  async listUserSubmissions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }

      const { problemId } = req.params;
      const submissions = (await Submission.find({
        userId: req.user.id,
        problemId,
      })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean()
        .exec()) as unknown as (SubmissionDocument & { _id: any })[];

      const items = submissions.map((s) => ({
        id: s._id.toString(),
        userId: s.userId.toString(),
        problemId: s.problemId.toString(),
        language: s.language,
        verdict: s.verdict,
        executionTimeMs: s.executionTimeMs,
        memoryUsedMb: s.memoryUsedMb,
        passedTestCases: s.passedTestCases,
        totalTestCases: s.totalTestCases,
        createdAt: s.createdAt.toISOString(),
      }));

      res.status(200).json({
        success: true,
        data: items,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/submissions/user/stats
   * Computes authoritative player stats from persisted submissions:
   * - Total submissions
   * - Solved problems count (distinct accepted problems)
   * - Difficulty-wise breakdown (easy, medium, hard)
   * - Acceptance rate
   */
  async getUserStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }

      const userId = new Types.ObjectId(req.user.id);
      const totalSubmissions = await Submission.countDocuments({ userId });
      const acceptedSubmissions = await Submission.countDocuments({ userId, verdict: "accepted" });

      // Find distinct accepted problem IDs
      const solvedProblemIds = await Submission.distinct("problemId", {
        userId,
        verdict: "accepted",
      });

      const solvedCount = solvedProblemIds.length;

      // Group by difficulty
      const difficultyBreakdown = { easy: 0, medium: 0, hard: 0 };
      if (solvedProblemIds.length > 0) {
        const solvedProblems = await Problem.find({
          _id: { $in: solvedProblemIds },
        })
          .select("difficulty")
          .lean()
          .exec();

        for (const p of solvedProblems) {
          if (p.difficulty === "easy") difficultyBreakdown.easy++;
          else if (p.difficulty === "medium") difficultyBreakdown.medium++;
          else if (p.difficulty === "hard") difficultyBreakdown.hard++;
        }
      }

      const acceptanceRate =
        totalSubmissions > 0
          ? Math.round((acceptedSubmissions / totalSubmissions) * 1000) / 10
          : 0;

      res.status(200).json({
        success: true,
        data: {
          totalSubmissions,
          acceptedSubmissions,
          solvedCount,
          acceptanceRate,
          difficultyBreakdown,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/submissions/user/recent
   * Returns player's recent submissions with problem metadata (title, slug, difficulty)
   */
  async getRecentSubmissions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }

      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 15));
      const submissions = await Submission.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("problemId", "title slug difficulty")
        .lean()
        .exec();

      const items = submissions.map((s: any) => {
        const prob = s.problemId || {};
        return {
          id: s._id.toString(),
          problemId: prob._id ? prob._id.toString() : s.problemId?.toString() || "",
          problemTitle: prob.title || "Unknown Problem",
          problemSlug: prob.slug || "",
          difficulty: prob.difficulty || "medium",
          language: s.language,
          verdict: s.verdict,
          executionTimeMs: s.executionTimeMs,
          memoryUsedMb: s.memoryUsedMb,
          passedTestCases: s.passedTestCases,
          totalTestCases: s.totalTestCases,
          createdAt: s.createdAt.toISOString(),
        };
      });

      res.status(200).json({
        success: true,
        data: items,
      });
    } catch (err) {
      next(err);
    }
  }
}
