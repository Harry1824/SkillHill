import { Request, Response, NextFunction } from "express";
import { Problem, ProblemDocument } from "./models/problem.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { NotFoundError } from "../../middleware/error-handler.js";
import { escapeRegex } from "../../utils/sanitize.utils.js";
import type { ProblemSummaryDto, ProblemDetailDto } from "@skillhill/contracts";

export class ProblemController {
  /**
   * GET /api/problems
   * Query params: difficulty, search, tag, page, limit
   */
  async listProblems(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const difficulty = req.query.difficulty as string | undefined;
      const search = req.query.search as string | undefined;
      const tag = req.query.tag as string | undefined;
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 20));

      const filter: Record<string, any> = { isPublished: true };

      if (difficulty && ["easy", "medium", "hard"].includes(difficulty)) {
        filter.difficulty = difficulty;
      }

      if (tag) {
        filter.tags = tag;
      }

      const escapedSearch = escapeRegex(search);
      if (escapedSearch) {
        filter.$or = [
          { title: { $regex: escapedSearch, $options: "i" } },
          { tags: { $regex: escapedSearch, $options: "i" } },
        ];
      }

      const total = await Problem.countDocuments(filter);
      const problems = (await Problem.find(filter)
        .select("title slug difficulty tags solvedCount submissionCount")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec()) as unknown as (ProblemDocument & { _id: any })[];

      const userSubmissionsMap = new Map<string, "solved" | "attempted">();
      if (req.user) {
        const problemIds = problems.map((p) => p._id);
        const userSubs = await Submission.find({
          userId: req.user.id,
          problemId: { $in: problemIds },
        })
          .select("problemId verdict")
          .lean()
          .exec();

        for (const sub of userSubs) {
          const pid = sub.problemId.toString();
          if (sub.verdict === "accepted") {
            userSubmissionsMap.set(pid, "solved");
          } else if (!userSubmissionsMap.has(pid)) {
            userSubmissionsMap.set(pid, "attempted");
          }
        }
      }

      const items: ProblemSummaryDto[] = problems.map((p) => {
        const pid = p._id.toString();
        const submissionCount = p.submissionCount || 0;
        const solvedCount = p.solvedCount || 0;
        const acceptanceRate =
          submissionCount > 0
            ? Math.round((solvedCount / submissionCount) * 1000) / 10
            : 0;

        return {
          id: pid,
          title: p.title,
          slug: p.slug,
          difficulty: p.difficulty,
          tags: p.tags,
          solvedCount,
          submissionCount,
          acceptanceRate,
          userStatus: userSubmissionsMap.get(pid) || "unsolved",
        };
      });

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
   * GET /api/problems/:slug
   * Exposes only sample test cases; hidden test cases remain server-side secret.
   */
  async getProblemBySlug(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { slug } = req.params;
      const problem = (await Problem.findOne({ slug, isPublished: true })
        .lean()
        .exec()) as (ProblemDocument & { _id: any }) | null;

      if (!problem) {
        throw new NotFoundError(`Problem '${slug}' not found`);
      }

      const sampleTestCases = (problem.testCases || [])
        .filter((tc) => tc.isSample)
        .map((tc) => ({
          id: (tc._id ? tc._id.toString() : "") || "",
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          isSample: true,
          explanation: tc.explanation,
        }));

      const responseDto: ProblemDetailDto = {
        id: problem._id.toString(),
        title: problem.title,
        slug: problem.slug,
        difficulty: problem.difficulty,
        tags: problem.tags,
        solvedCount: problem.solvedCount,
        description: problem.description,
        inputFormat: problem.inputFormat,
        outputFormat: problem.outputFormat,
        constraints: problem.constraints,
        sampleTestCases,
        timeLimitMs: problem.timeLimitMs,
        memoryLimitMb: problem.memoryLimitMb,
      };

      res.status(200).json({
        success: true,
        data: responseDto,
        starterTemplates: problem.starterTemplates || {},
      });
    } catch (err) {
      next(err);
    }
  }
}
