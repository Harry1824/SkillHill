import { Router } from "express";
import { TypingTestController } from "./typing-test.controller.js";
import { authenticatePlayer } from "../../middleware/auth.js";

export function createTypingTestRouter(): Router {
  const router = Router();
  const controller = new TypingTestController();

  // All persistence and attempt retrieval routes require player authentication
  router.post("/attempts", authenticatePlayer, (req, res, next) =>
    controller.saveAttempt(req, res, next)
  );

  router.get("/attempts/me", authenticatePlayer, (req, res, next) =>
    controller.getMyAttempts(req, res, next)
  );

  router.get("/attempts/stats", authenticatePlayer, (req, res, next) =>
    controller.getMyStats(req, res, next)
  );

  return router;
}
