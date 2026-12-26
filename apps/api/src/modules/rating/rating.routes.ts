import { Router } from "express";
import { RatingController } from "./rating.controller.js";
import { authenticateAdmin, optionalPlayer } from "../../middleware/auth.js";

export function createRatingRouter(): Router {
  const router = Router();
  const controller = new RatingController();

  // Public / Player routes
  router.get("/leaderboard", (req, res, next) => controller.getRatingLeaderboard(req, res, next));
  router.get("/user/:userId", optionalPlayer, (req, res, next) =>
    controller.getUserRatingProfile(req, res, next)
  );

  // Administrative finalization & recalculation routes
  router.post("/contests/:contestId/finalize", authenticateAdmin, (req, res, next) =>
    controller.finalizeContest(req, res, next)
  );
  router.post("/contests/:contestId/recalculate", authenticateAdmin, (req, res, next) =>
    controller.recalculateContest(req, res, next)
  );

  return router;
}
