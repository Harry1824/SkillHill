import mongoose, { Document, Schema, Types } from "mongoose";

export type UserRole = "user" | "player" | "admin" | "creator" | "moderator";
export type AccountStatus = "active" | "inactive" | "flagged" | "banned";
export type AuthProvider = "email" | "google" | "github";
export type KycStatus = "unsubmitted" | "pending" | "verified" | "rejected";

export interface IUser {
  firstName: string;
  lastName?: string;
  username?: string;
  email: string;
  password?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  authProvider: AuthProvider;
  googleId?: string;
  githubId?: string;
  avatarUrl?: string;
  googleAvatarUrl?: string;
  githubAvatarUrl?: string;
  customAvatarUrl?: string;
  customAvatarKey?: string;
  bio?: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  kycStatus: KycStatus;
  competitiveRating?: number;
  highestRating?: number;
  division?: string;
  ratedContestCount?: number;
  lastLoginAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = Document<Types.ObjectId, object, IUser> & IUser;

const UserSchema = new Schema<IUser>(
  {
    firstName: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
      maxlength: [50, "First name cannot exceed 50 characters"],
    },
    lastName: {
      type: String,
      default: "",
      trim: true,
      maxlength: [50, "Last name cannot exceed 50 characters"],
    },
    username: {
      type: String,
      trim: true,
      maxlength: [30, "Username cannot exceed 30 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email format"],
    },
    password: {
      type: String,
      select: false, // Omit bcrypt hash from ordinary database queries
    },
    role: {
      type: String,
      enum: {
        values: ["user", "player", "admin", "creator", "moderator"],
        message: "Invalid user role",
      },
      default: "user",
    },
    accountStatus: {
      type: String,
      enum: {
        values: ["active", "inactive", "flagged", "banned"],
        message: "Invalid account status",
      },
      default: "active",
    },
    authProvider: {
      type: String,
      enum: {
        values: ["email", "google", "github"],
        message: "Invalid auth provider",
      },
      default: "email",
    },
    googleId: {
      type: String,
      default: undefined,
    },
    githubId: {
      type: String,
      default: undefined,
    },
    avatarUrl: {
      type: String,
    },
    googleAvatarUrl: {
      type: String,
    },
    githubAvatarUrl: {
      type: String,
    },
    customAvatarUrl: {
      type: String,
    },
    customAvatarKey: {
      type: String,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [300, "Bio cannot exceed 300 characters"],
      default: "",
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    kycStatus: {
      type: String,
      enum: {
        values: ["unsubmitted", "pending", "verified", "rejected"],
        message: "Invalid KYC status",
      },
      default: "unsubmitted",
    },
    competitiveRating: {
      type: Number,
      default: 1200,
      index: true,
    },
    highestRating: {
      type: Number,
      default: 1200,
    },
    division: {
      type: String,
      default: "Intermediate",
    },
    ratedContestCount: {
      type: Number,
      default: 0,
    },
    lastLoginAt: {
      type: Date,
    },
    deletedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete (ret as { password?: string }).password;
        return ret;
      },
    },
  }
);

// Single, conflict-free index declarations:
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ role: 1, accountStatus: 1 });
UserSchema.index({ createdAt: -1 });
UserSchema.index({ deletedAt: 1 }, { sparse: true });

// Partial filter indexes: Ensure unique provider IDs while completely preventing collisions on null/missing values
UserSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: "string" } } }
);

UserSchema.index(
  { githubId: 1 },
  { unique: true, partialFilterExpression: { githubId: { $type: "string" } } }
);

UserSchema.index(
  { username: 1 },
  { unique: true, partialFilterExpression: { username: { $type: "string" } } }
);

export const User = mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
