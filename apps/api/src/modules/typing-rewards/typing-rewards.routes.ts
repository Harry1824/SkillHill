import { Router } from "express";
import { TypingRewardsController } from "./typing-rewards.controller.js";
import { authenticatePlayer, optionalPlayer } from "../../middleware/auth.js";
import { rateLimiter } from "../../middleware/rate-limiter.js";

export function createTypingRewardsRouter(): Router {
  const router = Router();
  const controller = new TypingRewardsController();

  const challengeLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 20, keyPrefix: "rl:rewards:challenge" });
  const verifyLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 20, keyPrefix: "rl:rewards:verify" });
  const redeemLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 5, keyPrefix: "rl:rewards:redeem" });

  // Public/Optional Routes (Guests can issue & verify challenges without saving persistent points)
  router.post("/challenge", optionalPlayer, challengeLimiter, (req, res, next) =>
    controller.issueChallenge(req, res, next)
  );

  router.post("/verify", optionalPlayer, verifyLimiter, (req, res, next) =>
    controller.verifyChallenge(req, res, next)
  );

  router.get("/config", (req, res, next) =>
    controller.getPublicConfig(req, res, next)
  );

  // Authenticated Player Routes
  router.get("/summary", authenticatePlayer, (req, res, next) =>
    controller.getSummary(req, res, next)
  );

  router.post("/redeem", authenticatePlayer, redeemLimiter, (req, res, next) =>
    controller.redeemPoints(req, res, next)
  );

  router.get("/redemptions", authenticatePlayer, (req, res, next) =>
    controller.getMyRedemptions(req, res, next)
  );

  router.get("/ledger", authenticatePlayer, (req, res, next) =>
    controller.getMyLedger(req, res, next)
  );

  return router;
}
