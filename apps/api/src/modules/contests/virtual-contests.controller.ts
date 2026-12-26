import { Request, Response, NextFunction } from "express";
import { VirtualContestsService } from "./virtual-contests.service.js";
import { SubmitVirtualCodeSchema } from "@skillhill/contracts";
import { BadRequestError } from "../../middleware/error-handler.js";

const service = new VirtualContestsService();

export class VirtualContestsController {
  async listEligibleContests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user ? (req.user.id || (req.user as any).userId) : undefined;
      const data = await service.listEligibleContests(userId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async startSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { id } = req.params;
      const session = await service.startSession(userId, id);
      res.status(201).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async getSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { sessionId } = req.params;
      const session = await service.getSession(userId, sessionId);
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async submitSolution(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { sessionId } = req.params;
      const parsed = SubmitVirtualCodeSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new BadRequestError(parsed.error.errors.map((e: any) => e.message).join(", "));
      }

      const { problemId, language, code } = parsed.data;
      const result = await service.submitSolution(userId, sessionId, problemId, language, code);
      res.status(202).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async finishSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { sessionId } = req.params;
      const session = await service.finishSession(userId, sessionId);
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async getStandings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user ? (req.user.id || (req.user as any).userId) : undefined;
      const { sessionId } = req.params;
      const standings = await service.getStandings(sessionId, userId);
      res.json({ success: true, data: standings });
    } catch (err) {
      next(err);
    }
  }

  async getUpsolvingSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { id } = req.params;
      const upsolving = await service.getUpsolvingSummary(userId, id);
      res.json({ success: true, data: upsolving });
    } catch (err) {
      next(err);
    }
  }

  async markProblemReviewed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id || (req.user as any)!.userId;
      const { id } = req.params;
      const { problemId } = req.body;
      if (!problemId) {
        throw new BadRequestError("problemId is required");
      }
      const result = await service.markProblemReviewed(userId, id, problemId);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
}
