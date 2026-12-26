import { Request, Response, NextFunction } from "express";
import { CreateTypingAttemptSchema } from "@skillhill/contracts";
import { TypingTestService } from "./typing-test.service.js";
import { UnauthorizedError, BadRequestError } from "../../middleware/error-handler.js";

const typingService = new TypingTestService();

export class TypingTestController {
  /**
   * POST /api/typing-test/attempts
   * Record a completed typing test attempt for the authenticated user.
   */
  async saveAttempt(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to persist typing test attempts");
      }

      const parseResult = CreateTypingAttemptSchema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError(
          `Invalid typing attempt data: ${parseResult.error.errors.map((e) => e.message).join(", ")}`
        );
      }

      // Consistency validation: totalChars should match correct + incorrect
      const input = parseResult.data;
      if (input.correctChars + input.incorrectChars !== input.totalChars) {
        throw new BadRequestError(
          "Inconsistent metrics: totalChars must equal correctChars + incorrectChars"
        );
      }

      const attempt = await typingService.saveAttempt(req.user.id, input);

      res.status(201).json({
        success: true,
        data: attempt,
        message: "Typing test attempt saved successfully",
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/typing-test/attempts/me
   * Retrieve paginated history of the authenticated user's own typing attempts.
   */
  async getMyAttempts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to view typing test history");
      }

      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;

      const result = await typingService.getUserAttempts(req.user.id, page, limit);

      res.status(200).json({
        success: true,
        data: result.data,
        pagination: {
          page: result.page,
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
   * GET /api/typing-test/attempts/stats
   * Retrieve the authenticated user's personal best, averages, and typing profile.
   */
  async getMyStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to view typing test stats");
      }

      const stats = await typingService.getUserStats(req.user.id);

      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (err) {
      next(err);
    }
  }
}
