import { Request, Response, NextFunction } from "express";
import { StudyPlansService } from "./study-plans.service.js";
import { CreateStudyPlanSchema, UpdateStudyPlanSchema } from "@skillhill/contracts";

const service = new StudyPlansService();

export class StudyPlansController {
  async listPlans(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user ? (req.user.id || (req.user as any).userId) : undefined;
      const { difficulty, topic, page, limit } = req.query;

      const result = await service.listPlans(userId, {
        difficulty: difficulty as string,
        topic: topic as string,
        page: page ? parseInt(page as string, 10) : 1,
        limit: limit ? parseInt(limit as string, 10) : 20,
      });

      res.json({ success: true, data: result.plans, total: result.total, page: result.page, limit: result.limit });
    } catch (err) {
      next(err);
    }
  }

  async getPlan(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user ? (req.user.id || (req.user as any).userId) : undefined;
      const { slug } = req.params;
      const plan = await service.getPlanBySlug(slug, userId);
      res.json({ success: true, data: plan });
    } catch (err) {
      next(err);
    }
  }

  async enroll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { id } = req.params;
      const enrollment = await service.enrollInPlan(userId, id);
      res.status(201).json({ success: true, data: enrollment });
    } catch (err) {
      next(err);
    }
  }

  async getMyEnrollments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const enrollments = await service.getMyEnrollments(userId);
      res.json({ success: true, data: enrollments });
    } catch (err) {
      next(err);
    }
  }

  async archiveEnrollment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { id } = req.params;
      await service.archiveEnrollment(userId, id);
      res.json({ success: true, message: "Study plan enrollment archived" });
    } catch (err) {
      next(err);
    }
  }

  // Admin endpoints
  async adminCreate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = CreateStudyPlanSchema.parse(req.body);
      const created = await service.adminCreatePlan(input);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }

  async adminUpdate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const input = UpdateStudyPlanSchema.parse(req.body);
      const updated = await service.adminUpdatePlan(id, input);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  async adminDelete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      await service.adminDeletePlan(id);
      res.json({ success: true, message: "Study plan deleted" });
    } catch (err) {
      next(err);
    }
  }

  async getPlansForProblem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { problemId } = req.params;
      const userId = req.user?.id || (req.user as any)?.userId;
      const plans = await service.getPlansForProblem(problemId, userId);
      res.json({ success: true, data: plans });
    } catch (err) {
      next(err);
    }
  }
}

