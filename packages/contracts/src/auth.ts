import { z } from "zod";

/**
 * Cookie Names for complete session boundary isolation (Mitigates SEC-01)
 */
export const COOKIE_NAMES = {
  USER_SESSION: "sh_user_session",
  USER_REFRESH: "sh_user_refresh",
  ADMIN_SESSION: "sh_admin_session",
  ADMIN_REFRESH: "sh_admin_refresh",
} as const;

export const UserRoleSchema = z.enum(["player", "user", "moderator", "admin", "creator"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const KycStatusSchema = z.enum([
  "not_submitted",
  "unsubmitted",
  "pending",
  "approved",
  "verified",
  "rejected",
]);
export type KycStatus = z.infer<typeof KycStatusSchema>;

/**
 * Public User Profile DTO (No sensitive hashes or tokens)
 */
export interface UserProfileDto {
  id: string;
  username: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: UserRole;
  accountStatus?: string;
  isEmailVerified: boolean;
  kycStatus: KycStatus;
  createdAt: string;
  avatarUrl?: string;
  customAvatarUrl?: string;
  googleAvatarUrl?: string;
  githubAvatarUrl?: string;
  bio?: string;
  competitiveRating?: number;
  highestRating?: number;
  division?: string;
  ratedContestCount?: number;
}


/**
 * JWT Access Token Payload
 */
export interface JwtTokenPayload {
  sub: string;
  username: string;
  role: UserRole;
  fid: string;
  jti: string;
  token_use: "access";
  aud?: string;
  iss?: string;
  context?: "player" | "admin";
  type?: "access" | "refresh";
  iat?: number;
  exp?: number;
}

/**
 * Authentication Schemas
 */
export const RegisterRequestSchema = z.object({
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must not exceed 30 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Username may only contain letters, numbers, and underscores")
    .optional(),
  firstName: z.string().min(1, "First name is required").max(50).optional(),
  lastName: z.string().min(1, "Last name is required").max(50).optional(),
  email: z.string().email("Invalid email address").toLowerCase().trim(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must not exceed 128 characters"),
  turnstileToken: z.string().optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  login: z.string().min(1, "Email or username is required").trim(),
  password: z.string().min(1, "Password is required"),
  turnstileToken: z.string().optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const KycSubmissionSchema = z.object({
  panNumber: z
    .string()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid Indian PAN number format")
    .trim(),
  bankAccountNumber: z
    .string()
    .min(9, "Bank account number must be at least 9 digits")
    .max(18, "Bank account number must not exceed 18 digits")
    .regex(/^[0-9]+$/, "Bank account number must only contain digits"),
  ifscCode: z
    .string()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid Indian IFSC code format")
    .trim(),
  upiId: z
    .string()
    .regex(/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/, "Invalid UPI ID format")
    .optional(),
});
export type KycSubmission = z.infer<typeof KycSubmissionSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().email("Invalid email address format").toLowerCase().trim(),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  token: z.string().min(1, "Reset token is required").trim(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must not exceed 128 characters"),
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

