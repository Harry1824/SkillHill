import { Router } from "express";
import { ProblemController } from "./problems.controller.js";
import { optionalPlayer } from "../../middleware/auth.js";

export function createProblemsRouter(): Router {
  const router = Router();
  const controller = new ProblemController();

  router.get("/", optionalPlayer, (req, res, next) => controller.listProblems(req, res, next));
  router.get("/:slug", optionalPlayer, (req, res, next) => controller.getProblemBySlug(req, res, next));

  return router;
}
