import { Router } from "express";
import { StudyPlansController } from "./study-plans.controller.js";
import { authenticatePlayer, optionalPlayer, authenticateAdmin } from "../../middleware/auth.js";

export function createStudyPlansRouter(): Router {
  const router = Router();
  const controller = new StudyPlansController();

  // Public / Optional Player browsing
  router.get("/", optionalPlayer, (req, res, next) => controller.listPlans(req, res, next));
  router.get("/user/my", authenticatePlayer, (req, res, next) => controller.getMyEnrollments(req, res, next));
  router.get("/by-problem/:problemId", optionalPlayer, (req, res, next) => controller.getPlansForProblem(req, res, next));
  router.get("/:slug", optionalPlayer, (req, res, next) => controller.getPlan(req, res, next));

  // Player enrollment & management
  router.post("/:id/enroll", authenticatePlayer, (req, res, next) => controller.enroll(req, res, next));
  router.post("/:id/archive", authenticatePlayer, (req, res, next) => controller.archiveEnrollment(req, res, next));

  // Admin plan management
  router.post("/admin", authenticateAdmin, (req, res, next) => controller.adminCreate(req, res, next));
  router.put("/admin/:id", authenticateAdmin, (req, res, next) => controller.adminUpdate(req, res, next));
  router.delete("/admin/:id", authenticateAdmin, (req, res, next) => controller.adminDelete(req, res, next));

  return router;
}
