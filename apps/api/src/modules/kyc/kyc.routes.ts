import { Router } from "express";
import { KycController } from "./kyc.controller.js";
import { authenticatePlayer, authenticateAdmin, requireUnrestrictedAccount } from "../../middleware/auth.js";

export function createKycRouter(): Router {
  const router = Router();
  const controller = new KycController();

  router.post(
    "/",
    authenticatePlayer,
    requireUnrestrictedAccount,
    (req, res, next) => controller.submitKyc(req, res, next)
  );
  router.get("/me", authenticatePlayer, (req, res, next) => controller.getMyKyc(req, res, next));

  // Admin KYC review
  router.post("/review/:userId", authenticateAdmin, (req, res, next) =>
    controller.reviewKyc(req, res, next)
  );

  return router;
}
