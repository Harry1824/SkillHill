import mongoose, { Document, Schema, Types } from "mongoose";

export interface IAdminAuditLog {
  adminId: Types.ObjectId;
  adminEmail: string;
  action: string;
  targetType: "problem" | "contest" | "user" | "submission" | "kyc" | "system";
  targetId?: string;
  metadata?: Record<string, any>;
  ip?: string;
  createdAt: Date;
}

export type AdminAuditLogDocument = Document<Types.ObjectId, object, IAdminAuditLog> & IAdminAuditLog;

const AdminAuditLogSchema = new Schema<IAdminAuditLog>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    adminEmail: { type: String, required: true },
    action: { type: String, required: true, index: true },
    targetType: {
      type: String,
      enum: ["problem", "contest", "user", "submission", "kyc", "system"],
      required: true,
      index: true,
    },
    targetId: { type: String, index: true },
    metadata: { type: Schema.Types.Mixed },
    ip: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AdminAuditLogSchema.index({ createdAt: -1 });

export const AdminAuditLog =
  mongoose.models.AdminAuditLog ||
  mongoose.model<IAdminAuditLog>("AdminAuditLog", AdminAuditLogSchema);
