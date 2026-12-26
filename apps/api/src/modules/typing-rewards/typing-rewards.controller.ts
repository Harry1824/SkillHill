import { Request, Response, NextFunction } from "express";
import {
  IssueChallengeSchema,
  VerifyChallengeSchema,
  RedeemPointsSchema,
} from "@skillhill/contracts";
import { TypingRewardsService } from "./typing-rewards.service.js";
import { UnauthorizedError, BadRequestError } from "../../middleware/error-handler.js";

const rewardsService = new TypingRewardsService();

export class TypingRewardsController {
  /**
   * POST /api/typing-rewards/challenge
   * Issue an authorized typing challenge. Available for both guests and authenticated users.
   */
  async issueChallenge(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parseResult = IssueChallengeSchema.safeParse(req.body);
      const category = parseResult.success ? parseResult.data.category : "programming";
      const durationSeconds = parseResult.success ? parseResult.data.durationSeconds : 60;
      const userId = req.user?.id;

      const challenge = await rewardsService.issueChallenge(userId, category, durationSeconds);

      res.status(200).json({
        success: true,
        data: challenge,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/typing-rewards/verify
   * Verify challenge completion, compute server-side score, and credit points if eligible.
   */
  async verifyChallenge(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parseResult = VerifyChallengeSchema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError(
          `Invalid verification payload: ${parseResult.error.errors.map((e) => e.message).join(", ")}`
        );
      }

      const result = await rewardsService.verifyChallenge(req.user?.id, parseResult.data);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/typing-rewards/summary
   * Authenticated player's points balance, estimated rupee reward, active tiers, and daily caps.
   */
  async getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to view reward balance");
      }

      const summary = await rewardsService.getUserRewardSummary(req.user.id);

      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/typing-rewards/redeem
   * Request point redemption into a rupee reward.
   */
  async redeemPoints(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to redeem reward points");
      }

      const parseResult = RedeemPointsSchema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError(
          `Invalid redemption request: ${parseResult.error.errors.map((e) => e.message).join(", ")}`
        );
      }

      const redemption = await rewardsService.redeemPoints(
        req.user.id,
        req.user.email,
        req.user.username || req.user.email.split("@")[0],
        parseResult.data.tierPoints
      );

      res.status(201).json({
        success: true,
        data: redemption,
        message: "Reward redemption request submitted successfully for staff review",
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/typing-rewards/redemptions
   * User's own paginated redemption request history.
   */
  async getMyRedemptions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to view redemption history");
      }

      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;

      const result = await rewardsService.getUserRedemptions(req.user.id, page, limit);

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
   * GET /api/typing-rewards/ledger
   * User's own paginated immutable ledger entries.
   */
  async getMyLedger(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to view points ledger");
      }

      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const result = await rewardsService.getUserLedger(req.user.id, page, limit);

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
   * GET /api/typing-rewards/config
   * Public active conversion schedule and rules.
   */
  async getPublicConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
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
}
