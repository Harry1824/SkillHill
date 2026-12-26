import { Router } from "express";
import { AdminController } from "./admin.controller.js";
import { authenticateAdmin } from "../../middleware/auth.js";
import { rateLimiter } from "../../middleware/rate-limiter.js";

export function createAdminRouter(): Router {
  const router = Router();
  const controller = new AdminController();

  // All admin routes strictly require admin session authentication
  router.use(authenticateAdmin);

  const adminMutationLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 30, keyPrefix: "rl:admin:mut" });

  // System stats & overview
  router.get("/stats", (req, res, next) => controller.getSystemStats(req, res, next));

  // Problem management
  router.get("/problems", (req, res, next) => controller.listAllProblems(req, res, next));
  router.get("/problems/:id", (req, res, next) => controller.getProblem(req, res, next));
  router.post("/problems", adminMutationLimiter, (req, res, next) => controller.createProblem(req, res, next));
  router.put("/problems/:id", adminMutationLimiter, (req, res, next) => controller.updateProblem(req, res, next));
  router.delete("/problems/:id", adminMutationLimiter, (req, res, next) => controller.deleteProblem(req, res, next));

  // Contest management
  router.get("/contests", (req, res, next) => controller.listAllContests(req, res, next));
  router.get("/contests/:id", (req, res, next) => controller.getContest(req, res, next));
  router.post("/contests", adminMutationLimiter, (req, res, next) => controller.createContest(req, res, next));
  router.put("/contests/:id", adminMutationLimiter, (req, res, next) => controller.updateContest(req, res, next));
  router.delete("/contests/:id", adminMutationLimiter, (req, res, next) => controller.deleteContest(req, res, next));

  // Submission monitoring & rejudging
  router.get("/submissions", (req, res, next) => controller.listSubmissions(req, res, next));
  router.get("/submissions/:id", (req, res, next) => controller.getSubmissionDetails(req, res, next));
  router.post("/submissions/:id/rejudge", adminMutationLimiter, (req, res, next) => controller.rejudgeSubmission(req, res, next));

  // User moderation
  router.get("/users", (req, res, next) => controller.listUsers(req, res, next));
  router.get("/users/:id", (req, res, next) => controller.getUserDetails(req, res, next));
  router.patch("/users/:id/status", adminMutationLimiter, (req, res, next) => controller.updateUserStatus(req, res, next));
  router.patch("/users/:id/role", adminMutationLimiter, (req, res, next) => controller.updateUserRole(req, res, next));

  // Pending KYC review queue
  router.get("/kyc/pending", (req, res, next) => controller.listPendingKyc(req, res, next));
  router.patch("/kyc/:id/review", adminMutationLimiter, (req, res, next) => controller.reviewKyc(req, res, next));

  // Audit trail stream
  router.get("/audit", (req, res, next) => controller.listAuditLogs(req, res, next));

  // Typing Speed Rewards & Redemption Management
  router.get("/rewards/config", (req, res, next) => controller.getRewardConfig(req, res, next));
  router.put("/rewards/config", adminMutationLimiter, (req, res, next) => controller.updateRewardConfig(req, res, next));
  router.get("/rewards/redemptions", (req, res, next) => controller.listRedemptions(req, res, next));
  router.patch("/rewards/redemptions/:id", adminMutationLimiter, (req, res, next) => controller.reviewRedemption(req, res, next));
  router.get("/rewards/ledger", (req, res, next) => controller.listRewardLedger(req, res, next));

  return router;
}
