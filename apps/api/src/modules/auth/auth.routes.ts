import { Router } from "express";
import { AuthController } from "./controllers/auth.controller.js";
import { authenticatePlayer } from "../../middleware/auth.js";
import { rateLimiter } from "../../middleware/rate-limiter.js";

export function createAuthRouter(): Router {
  const router = Router();
  const controller = new AuthController();

  const loginLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 10, keyPrefix: "rl:player:login" });
  const registerLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 10, keyPrefix: "rl:player:register" });
  const oauthLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 30, keyPrefix: "rl:oauth:init" });
  const forgotPasswordLimiter = rateLimiter({ windowSeconds: 900, maxRequests: 5, keyPrefix: "rl:auth:forgot" });
  const resetPasswordLimiter = rateLimiter({ windowSeconds: 900, maxRequests: 10, keyPrefix: "rl:auth:reset" });

  router.post("/register", registerLimiter, (req, res, next) => controller.register(req, res, next));
  router.post("/login", loginLimiter, (req, res, next) => controller.login(req, res, next));
  router.post("/refresh", (req, res, next) => controller.refresh(req, res, next));
  router.post("/logout", authenticatePlayer, (req, res, next) => controller.logout(req, res, next));
  router.get("/me", authenticatePlayer, (req, res, next) => controller.me(req, res, next));
  router.put("/profile", authenticatePlayer, (req, res, next) => controller.updateProfile(req, res, next));
  router.put("/change-password", authenticatePlayer, (req, res, next) => controller.changePassword(req, res, next));
  router.post("/forgot-password", forgotPasswordLimiter, (req, res, next) => controller.forgotPassword(req, res, next));
  router.post("/reset-password", resetPasswordLimiter, (req, res, next) => controller.resetPassword(req, res, next));

  // OAuth endpoints
  router.get("/oauth/google", oauthLimiter, (req, res) => controller.oauthGoogle(req, res));
  router.get("/oauth/google/callback", (req, res, next) => controller.oauthGoogleCallback(req, res, next));
  router.post("/oauth/google/callback", (req, res, next) => controller.oauthGoogleCallback(req, res, next));

  router.get("/oauth/github", oauthLimiter, (req, res, next) => controller.oauthGithub(req, res, next));
  router.get("/oauth/github/callback", (req, res, next) => controller.oauthGithubCallback(req, res, next));
  router.post("/oauth/github/callback", (req, res, next) => controller.oauthGithubCallback(req, res, next));

  return router;
}
