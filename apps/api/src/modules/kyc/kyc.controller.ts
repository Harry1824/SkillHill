import { Request, Response, NextFunction } from "express";
import { KycSubmissionSchema } from "@skillhill/contracts";
import { UserKyc, IUserKyc } from "../auth/models/user-kyc.model.js";
import { User } from "../auth/models/user.model.js";
import { encryptPii, maskUpi } from "../../utils/encryption.js";
import { UnauthorizedError, NotFoundError, BadRequestError } from "../../middleware/error-handler.js";

export class KycController {
  /**
   * POST /api/kyc
   * Submit KYC details with authenticated AES-256-GCM encryption and AAD user binding.
   */
  async submitKyc(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }

      const input = KycSubmissionSchema.parse(req.body);
      const userId = req.user.id;

      // Encrypt sensitive PII with AAD bound to user ID
      const panEncrypted = encryptPii(input.panNumber, userId);
      const bankAccountEncrypted = encryptPii(input.bankAccountNumber, userId);
      const ifscEncrypted = encryptPii(input.ifscCode, userId);
      const upiEncrypted = input.upiId ? encryptPii(input.upiId, userId) : undefined;

      const panLast4 = input.panNumber.slice(-4);
      const bankAccountLast4 = input.bankAccountNumber.slice(-4);
      const upiMasked = input.upiId ? maskUpi(input.upiId) : undefined;

      const kyc = await UserKyc.findOneAndUpdate(
        { userId },
        {
          $set: {
            panEncrypted,
            bankAccountEncrypted,
            ifscEncrypted,
            upiEncrypted,
            panLast4,
            bankAccountLast4,
            upiMasked,
            status: "pending",
            rejectionReason: null,
          },
        },
        { upsert: true, new: true }
      );

      // Update User model KYC status
      await User.findByIdAndUpdate(userId, { $set: { kycStatus: "pending" } });

      res.status(200).json({
        success: true,
        kyc: {
          status: kyc.status,
          panLast4: kyc.panLast4,
          bankAccountLast4: kyc.bankAccountLast4,
          upiMasked: kyc.upiMasked,
          createdAt: kyc.createdAt,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/kyc/me
   * Return masked KYC information without leaking decrypted sensitive data.
   */
  async getMyKyc(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError("Authentication required");
      }

      const kyc = await UserKyc.findOne({ userId: req.user.id }).exec();

      if (!kyc) {
        res.status(200).json({
          success: true,
          kyc: {
            status: "unsubmitted",
          },
        });
        return;
      }

      res.status(200).json({
        success: true,
        kyc: {
          status: kyc.status,
          panLast4: kyc.panLast4,
          bankAccountLast4: kyc.bankAccountLast4,
          upiMasked: kyc.upiMasked,
          verifiedAt: kyc.verifiedAt,
          rejectionReason: kyc.rejectionReason,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/kyc/:userId/review
   * Administrative KYC review (approve/reject).
   */
  async reviewKyc(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { userId } = req.params;
      const { status, rejectionReason } = req.body;

      if (!["verified", "rejected"].includes(status)) {
        throw new BadRequestError("Status must be either 'verified' or 'rejected'");
      }

      const kyc = await UserKyc.findOneAndUpdate(
        { userId },
        {
          $set: {
            status,
            rejectionReason: status === "rejected" ? rejectionReason : null,
            verifiedAt: status === "verified" ? new Date() : null,
            reviewedBy: req.user?.id,
          },
        },
        { new: true }
      );

      if (!kyc) {
        throw new NotFoundError("KYC record not found");
      }

      await User.findByIdAndUpdate(userId, { $set: { kycStatus: status } });

      res.status(200).json({
        success: true,
        kyc: {
          status: kyc.status,
          panLast4: kyc.panLast4,
          bankAccountLast4: kyc.bankAccountLast4,
          upiMasked: kyc.upiMasked,
          verifiedAt: kyc.verifiedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}
