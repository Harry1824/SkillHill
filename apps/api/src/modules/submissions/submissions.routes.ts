import { Router } from "express";
import { SubmissionController } from "./submissions.controller.js";
import { authenticatePlayer } from "../../middleware/auth.js";
import { rateLimiter } from "../../middleware/rate-limiter.js";

export function createSubmissionsRouter(): Router {
  const router = Router();
  const controller = new SubmissionController();

  const runLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 15, keyPrefix: "rl:sub:run" });
  const submitLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 10, keyPrefix: "rl:sub:submit" });

  router.post("/run", authenticatePlayer, runLimiter, (req, res, next) => controller.runCode(req, res, next));
  router.post("/", authenticatePlayer, submitLimiter, (req, res, next) => controller.submitCode(req, res, next));
  router.get("/user/stats", authenticatePlayer, (req, res, next) => controller.getUserStats(req, res, next));
  router.get("/user/recent", authenticatePlayer, (req, res, next) => controller.getRecentSubmissions(req, res, next));
  router.get("/:id", authenticatePlayer, (req, res, next) => controller.getSubmission(req, res, next));
  router.get("/problem/:problemId", authenticatePlayer, (req, res, next) =>
    controller.listUserSubmissions(req, res, next)
  );

  return router;
}
