import { Router } from "express";
import { UsersController } from "./users.controller.js";
import { optionalPlayer, authenticatePlayer } from "../../middleware/auth.js";
import { rateLimiter } from "../../middleware/rate-limiter.js";
import { avatarUploadMiddleware } from "./middleware/avatar-upload.middleware.js";

export function createUsersRouter(): Router {
  const router = Router();
  const controller = new UsersController();

  const avatarUploadLimiter = rateLimiter({
    windowSeconds: 900,
    maxRequests: 15,
    keyPrefix: "rl:user:avatar",
  });

  router.get("/profile/:usernameOrId", optionalPlayer, (req, res, next) =>
    controller.getProfile(req, res, next)
  );

  router.get("/profile/:usernameOrId/stats", optionalPlayer, (req, res, next) =>
    controller.getUserStats(req, res, next)
  );

  router.get("/profile/:usernameOrId/solved-problems", optionalPlayer, (req, res, next) =>
    controller.getSolvedProblems(req, res, next)
  );

  router.get("/profile/:usernameOrId/contests", optionalPlayer, (req, res, next) =>
    controller.getUserContests(req, res, next)
  );

  router.get("/profile/:usernameOrId/achievements", optionalPlayer, (req, res, next) =>
    controller.getUserAchievements(req, res, next)
  );

  router.put("/profile", authenticatePlayer, (req, res, next) =>
    controller.updateProfile(req, res, next)
  );

  // Profile Avatar Upload & Removal Endpoints
  router.post(
    ["/profile/avatar", "/avatar"],
    authenticatePlayer,
    avatarUploadLimiter,
    avatarUploadMiddleware,
    (req, res, next) => controller.uploadAvatar(req, res, next)
  );

  router.delete(
    ["/profile/avatar", "/avatar"],
    authenticatePlayer,
    (req, res, next) => controller.removeAvatar(req, res, next)
  );

  return router;
}

