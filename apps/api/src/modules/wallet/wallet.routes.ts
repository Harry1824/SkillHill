import { Router } from "express";
import { authenticatePlayer } from "../../middleware/auth.js";

export function createWalletRouter(): Router {
  const router = Router();

  router.use(authenticatePlayer);

  router.get("/balance", (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        userId: req.user?.id,
        balancePaise: 0,
        currency: "INR",
        paymentsEnabled: false,
        statusNotice: "Financial transactions and deposits are currently held (PAYMENT_ENABLED=false). All competitions and workspaces are free to enter.",
      },
    });
  });

  router.post("/deposit", (_req, res) => {
    res.status(402).json({
      success: false,
      error: {
        message: "Payment deposits are currently disabled (PAYMENT_ENABLED=false).",
        code: "PAYMENTS_DISABLED",
        statusCode: 402,
      },
    });
  });

  router.post("/withdraw", (_req, res) => {
    res.status(402).json({
      success: false,
      error: {
        message: "Payout withdrawals are currently disabled (PAYMENT_ENABLED=false).",
        code: "PAYMENTS_DISABLED",
        statusCode: 402,
      },
    });
  });

  return router;
}
