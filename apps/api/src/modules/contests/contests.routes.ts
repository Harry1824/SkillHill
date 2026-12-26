import { Router } from "express";
import { ContestController } from "./contests.controller.js";
import { VirtualContestsController } from "./virtual-contests.controller.js";
import { authenticatePlayer, optionalPlayer } from "../../middleware/auth.js";
import { rateLimiter } from "../../middleware/rate-limiter.js";

export function createContestsRouter(): Router {
  const router = Router();
  const contestController = new ContestController();
  const virtualController = new VirtualContestsController();

  const registerLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 10, keyPrefix: "rl:contest:register" });
  const virtualStartLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 10, keyPrefix: "rl:contest:vstart" });
  const virtualSubmitLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 10, keyPrefix: "rl:contest:vsubmit" });

  // Virtual contest routes (Specific paths MUST precede /:idOrSlug)
  router.get("/virtual/eligible", optionalPlayer, (req, res, next) =>
    virtualController.listEligibleContests(req, res, next)
  );
  router.get("/virtual/sessions/:sessionId", authenticatePlayer, (req, res, next) =>
    virtualController.getSession(req, res, next)
  );
  router.post("/virtual/sessions/:sessionId/submit", authenticatePlayer, virtualSubmitLimiter, (req, res, next) =>
    virtualController.submitSolution(req, res, next)
  );
  router.post("/virtual/sessions/:sessionId/finish", authenticatePlayer, (req, res, next) =>
    virtualController.finishSession(req, res, next)
  );
  router.get("/virtual/sessions/:sessionId/standings", optionalPlayer, (req, res, next) =>
    virtualController.getStandings(req, res, next)
  );

  // Contest-specific virtual & upsolving routes
  router.post("/:id/virtual/start", authenticatePlayer, virtualStartLimiter, (req, res, next) =>
    virtualController.startSession(req, res, next)
  );
  router.get("/:id/upsolving", authenticatePlayer, (req, res, next) =>
    virtualController.getUpsolvingSummary(req, res, next)
  );
  router.post("/:id/upsolving/review", authenticatePlayer, (req, res, next) =>
    virtualController.markProblemReviewed(req, res, next)
  );

  // Core contest endpoints
  router.get("/", (req, res, next) => contestController.listContests(req, res, next));
  router.get("/:idOrSlug", (req, res, next) => contestController.getContest(req, res, next));
  router.post("/:id/register", authenticatePlayer, registerLimiter, (req, res, next) =>
    contestController.registerContest(req, res, next)
  );
  router.get("/:id/problems", authenticatePlayer, (req, res, next) =>
    contestController.getContestProblems(req, res, next)
  );
  router.get("/:id/leaderboard", (req, res, next) => contestController.getLeaderboard(req, res, next));

  return router;
}
