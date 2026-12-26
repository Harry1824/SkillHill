import { Router } from "express";
import { AdminAuthController } from "./controllers/admin-auth.controller.js";
import { authenticateAdmin } from "../../middleware/auth.js";
import { rateLimiter } from "../../middleware/rate-limiter.js";

export function createAdminAuthRouter(): Router {
  const router = Router();
  const controller = new AdminAuthController();

  const adminLoginLimiter = rateLimiter({
    windowSeconds: 60,
    maxRequests: 5,
    keyPrefix: "rl:admin:login",
    message: "Too many admin login attempts. Please wait 60 seconds before trying again.",
  });

  router.post("/login", adminLoginLimiter, (req, res, next) => controller.login(req, res, next));
  router.post("/refresh", (req, res, next) => controller.refresh(req, res, next));
  router.post("/logout", authenticateAdmin, (req, res, next) => controller.logout(req, res, next));
  router.get("/me", authenticateAdmin, (req, res, next) => controller.me(req, res, next));
  router.post("/revoke-session/:familyId", authenticateAdmin, (req, res, next) =>
    controller.revokeSession(req, res, next)
  );

  return router;
}
