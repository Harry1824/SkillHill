import mongoose, { Document, Schema, Types } from "mongoose";

export interface IPasswordResetToken {
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  ipAddress?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type PasswordResetTokenDocument = Document<Types.ObjectId, object, IPasswordResetToken> &
  IPasswordResetToken;

const PasswordResetTokenSchema = new Schema<IPasswordResetToken>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "userId is required"],
      index: true,
    },
    tokenHash: {
      type: String,
      required: [true, "tokenHash is required"],
    },
    expiresAt: {
      type: Date,
      required: [true, "expiresAt is required"],
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    ipAddress: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for fast lookup, uniqueness, and TTL expiration cleanup
PasswordResetTokenSchema.index({ tokenHash: 1 }, { unique: true });
PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordResetToken =
  mongoose.models.PasswordResetToken ||
  mongoose.model<IPasswordResetToken>("PasswordResetToken", PasswordResetTokenSchema);
