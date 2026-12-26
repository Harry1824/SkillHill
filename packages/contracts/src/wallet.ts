import { z } from "zod";
import type { Paise } from "./common.js";

export const TransactionTypeSchema = z.enum([
  "deposit",
  "entry_fee",
  "prize_payout",
  "refund",
  "withdrawal",
]);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const TransactionStatusSchema = z.enum([
  "pending",
  "completed",
  "failed",
  "reversed",
]);
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export interface WalletDto {
  id: string;
  userId: string;
  balancePaise: Paise;
  totalWonPaise: Paise;
  totalDepositedPaise: Paise;
  totalWithdrawnPaise: Paise;
  updatedAt: string;
}

export interface TransactionDto {
  id: string;
  walletId: string;
  type: TransactionType;
  amountPaise: Paise;
  balanceAfterPaise: Paise;
  status: TransactionStatus;
  description: string;
  referenceId?: string;
  createdAt: string;
}

export const DepositRequestSchema = z.object({
  amountPaise: z
    .number()
    .int("Amount must be an integer in paise")
    .min(1000, "Minimum deposit is ₹10 (1,000 paise)")
    .max(5000000, "Maximum deposit is ₹50,000 (5,000,000 paise)"),
});
export type DepositRequest = z.infer<typeof DepositRequestSchema>;

export const WithdrawalRequestSchema = z.object({
  amountPaise: z
    .number()
    .int("Amount must be an integer in paise")
    .min(10000, "Minimum withdrawal is ₹100 (10,000 paise)")
    .max(1000000, "Maximum withdrawal is ₹10,000 per request"),
});
export type WithdrawalRequest = z.infer<typeof WithdrawalRequestSchema>;
