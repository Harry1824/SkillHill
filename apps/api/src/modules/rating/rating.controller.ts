import { Request, Response, NextFunction } from "express";
import { RatingService } from "./rating.service.js";
import { BadRequestError } from "../../middleware/error-handler.js";

const service = new RatingService();

export class RatingController {
  async getUserRatingProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let { userId } = req.params;
      if (userId === "me") {
        if (!req.user) {
          throw new BadRequestError("User identifier or authentication required");
        }
        userId = req.user.id || (req.user as any).userId;
      }
      const profile = await service.getUserRatingProfile(userId);
      res.json({ success: true, data: profile });
    } catch (err) {
      next(err);
    }
  }

  async getRatingLeaderboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { limit, page } = req.query;
      const parsedLimit = limit ? parseInt(limit as string, 10) : 50;
      const parsedPage = page ? parseInt(page as string, 10) : 1;

      const result = await service.getRatingLeaderboard(parsedLimit, parsedPage);
      res.json({
        success: true,
        data: result.entries,
        total: result.total,
        page: result.page,
        limit: result.limit,
      });
    } catch (err) {
      next(err);
    }
  }

  async finalizeContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { contestId } = req.params;
      const result = await service.finalizeContestRating(contestId);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async recalculateContest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { contestId } = req.params;
      const result = await service.recalculateContestRating(contestId);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
}
