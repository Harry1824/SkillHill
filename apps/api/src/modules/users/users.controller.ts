import { Request, Response, NextFunction } from "express";
import { UsersService } from "./users.service.js";
import { AuthService } from "../auth/services/auth.service.js";
import { SolvedProblemsQuerySchema, UpdateProfileInputSchema } from "@skillhill/contracts";
import { UnauthorizedError, BadRequestError } from "../../middleware/error-handler.js";

const service = new UsersService();
const authService = new AuthService();

export class UsersController {
  async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { usernameOrId } = req.params;
      const currentUserId = req.user?.id || (req.user as any)?.userId;
      const profile = await service.getPublicProfile(usernameOrId, currentUserId);
      res.status(200).json({ success: true, data: profile });
    } catch (err) {
      next(err);
    }
  }

  async getUserStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { usernameOrId } = req.params;
      const currentUserId = req.user?.id || (req.user as any)?.userId;
      const stats = await service.getUserStats(usernameOrId, currentUserId);
      res.status(200).json({ success: true, data: stats });
    } catch (err) {
      next(err);
    }
  }

  async getSolvedProblems(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { usernameOrId } = req.params;
      const currentUserId = req.user?.id || (req.user as any)?.userId;
      const query = SolvedProblemsQuerySchema.parse(req.query);
      const result = await service.getUserSolvedProblems(usernameOrId, query, currentUserId);
      res.status(200).json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  }

  async getUserContests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { usernameOrId } = req.params;
      const currentUserId = req.user?.id || (req.user as any)?.userId;
      const contests = await service.getUserContests(usernameOrId, currentUserId);
      res.status(200).json({ success: true, data: contests });
    } catch (err) {
      next(err);
    }
  }

  async getUserAchievements(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { usernameOrId } = req.params;
      const currentUserId = req.user?.id || (req.user as any)?.userId;
      const achievements = await service.getUserAchievements(usernameOrId, currentUserId);
      res.status(200).json({ success: true, data: achievements });
    } catch (err) {
      next(err);
    }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to update profile");
      }
      const input = UpdateProfileInputSchema.parse(req.body);
      const updatedUser = await authService.updateProfile(req.user.id, input);
      res.status(200).json({ success: true, data: updatedUser, user: updatedUser });
    } catch (err) {
      next(err);
    }
  }

  async uploadAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to upload avatar");
      }
      if (!req.file || !req.file.buffer) {
        throw new BadRequestError("No image file uploaded. Expected 'avatar' multipart field.");
      }
      const updatedUser = await service.uploadAvatar(
        req.user.id,
        req.file.buffer,
        req.file.originalname || "avatar.webp"
      );
      res.status(200).json({ success: true, data: updatedUser, user: updatedUser });
    } catch (err) {
      next(err);
    }
  }

  async removeAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required to remove avatar");
      }
      const updatedUser = await service.removeAvatar(req.user.id);
      res.status(200).json({ success: true, data: updatedUser, user: updatedUser });
    } catch (err) {
      next(err);
    }
  }
}

