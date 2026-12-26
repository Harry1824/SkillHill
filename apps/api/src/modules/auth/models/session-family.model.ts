import mongoose, { Document, Schema, Types } from "mongoose";

export const FamilyRevocationReasonEnum = [
  "logout",
  "reuse_detected",
  "admin_revocation",
  "account_banned",
  "expired",
  "password_reset",
] as const;

export type FamilyRevocationReason = (typeof FamilyRevocationReasonEnum)[number];
export type SessionContext = "player" | "admin";

export interface ISessionFamily {
  familyId: string;
  userId: Types.ObjectId;
  context: SessionContext;
  revokedAt: Date | null;
  revokedReason: FamilyRevocationReason | null;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type SessionFamilyDocument = Document<Types.ObjectId, object, ISessionFamily> & ISessionFamily;

const SessionFamilySchema = new Schema<ISessionFamily>(
  {
    familyId: {
      type: String,
      required: [true, "familyId is required"],
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "userId is required"],
    },
    context: {
      type: String,
      enum: {
        values: ["player", "admin"],
        message: "Invalid session context",
      },
      required: [true, "context is required"],
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      enum: {
        values: FamilyRevocationReasonEnum,
        message: "Invalid revocation reason",
      },
      default: null,
    },
    userAgent: {
      type: String,
    },
    ipAddress: {
      type: String,
    },
    expiresAt: {
      type: Date,
      required: [true, "expiresAt is required"],
    },
  },
  {
    timestamps: true,
  }
);

// Single, conflict-free index declarations:
SessionFamilySchema.index({ familyId: 1 }, { unique: true });
SessionFamilySchema.index({ userId: 1, context: 1 });
SessionFamilySchema.index({ familyId: 1, revokedAt: 1 }); // Composite index for instant validity queries
SessionFamilySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB TTL cleanup

export const SessionFamily =
  mongoose.models.SessionFamily || mongoose.model<ISessionFamily>("SessionFamily", SessionFamilySchema);
