import mongoose, { Document, Schema, Types } from "mongoose";

export interface IRefreshToken {
  tokenHash: string; // SHA-256 hash of the opaque refresh token (never raw plaintext)
  familyId: string; // References SessionFamily.familyId
  consumedAt: Date | null; // null while active; populated upon single-use consumption
  replacedByHash?: string; // SHA-256 hash of the replacement refresh token
  expiresAt: Date;
  createdAt: Date;
}

export type RefreshTokenDocument = Document<Types.ObjectId, object, IRefreshToken> & IRefreshToken;

const RefreshTokenSchema = new Schema<IRefreshToken>(
  {
    tokenHash: {
      type: String,
      required: [true, "tokenHash is required"],
    },
    familyId: {
      type: String,
      required: [true, "familyId is required"],
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    replacedByHash: {
      type: String,
    },
    expiresAt: {
      type: Date,
      required: [true, "expiresAt is required"],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, // Tokens are immutable after consumption
  }
);

// Single, conflict-free index declarations:
RefreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
RefreshTokenSchema.index({ familyId: 1 });
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB TTL cleanup

export const RefreshToken =
  mongoose.models.RefreshToken || mongoose.model<IRefreshToken>("RefreshToken", RefreshTokenSchema);
