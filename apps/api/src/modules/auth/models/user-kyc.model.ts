import mongoose, { Document, Schema, Types } from "mongoose";

export type KycVerificationStatus = "pending" | "verified" | "rejected";

export interface IUserKyc {
  userId: Types.ObjectId;
  // Encrypted fields (AES-256-GCM, select: false - strictly excluded from ordinary queries)
  panEncrypted?: string;
  bankAccountEncrypted?: string;
  ifscEncrypted?: string;
  upiEncrypted?: string;
  // Masked display fields (safe for client REST responses)
  panLast4?: string;
  bankAccountLast4?: string;
  upiMasked?: string;
  status: KycVerificationStatus;
  verifiedAt?: Date;
  reviewedBy?: Types.ObjectId;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type UserKycDocument = Document<Types.ObjectId, object, IUserKyc> & IUserKyc;

const UserKycSchema = new Schema<IUserKyc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "userId is required"],
    },
    panEncrypted: {
      type: String,
      select: false, // Omit encrypted ciphertext from general API queries
    },
    bankAccountEncrypted: {
      type: String,
      select: false,
    },
    ifscEncrypted: {
      type: String,
      select: false,
    },
    upiEncrypted: {
      type: String,
      select: false,
    },
    panLast4: {
      type: String,
      maxlength: 4,
    },
    bankAccountLast4: {
      type: String,
      maxlength: 4,
    },
    upiMasked: {
      type: String,
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "verified", "rejected"],
        message: "Invalid KYC verification status",
      },
      default: "pending",
    },
    verifiedAt: {
      type: Date,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    rejectionReason: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Single, conflict-free index declarations:
UserKycSchema.index({ userId: 1 }, { unique: true });
UserKycSchema.index({ status: 1 });

export const UserKyc = mongoose.models.UserKyc || mongoose.model<IUserKyc>("UserKyc", UserKycSchema);
