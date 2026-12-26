import bcrypt from "bcryptjs";
import crypto from "crypto";
import { RegisterRequest, LoginRequest, UserProfileDto } from "@skillhill/contracts";
import { User, IUser, UserRole } from "../models/user.model.js";
import { RefreshToken } from "../models/refresh-token.model.js";
import { SessionFamily, SessionContext } from "../models/session-family.model.js";
import { SessionRepository } from "../repositories/session.repository.js";
import {
  generateAccessToken,
  generateOpaqueRefreshToken,
  hashToken,
} from "../utils/token.utils.js";
import {
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  BadRequestError,
  NotFoundError,
} from "../../../middleware/error-handler.js";
import { logger } from "../../../infrastructure/logger.js";
import { getEnv } from "../../../config/env.js";
import { PasswordResetToken } from "../models/password-reset-token.model.js";
import { EmailService } from "./email.service.js";
import { getEffectiveAvatar } from "../utils/avatar.utils.js";

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function toUserProfileDto(user: IUser & { _id: any }): UserProfileDto {
  const username =
    user.username ||
    (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
    user.email.split("@")[0] ||
    "player";

  return {
    id: user._id.toString(),
    username,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    accountStatus: user.accountStatus,
    isEmailVerified: user.isEmailVerified,
    kycStatus: user.kycStatus,
    createdAt: user.createdAt ? user.createdAt.toISOString() : new Date().toISOString(),
    avatarUrl: getEffectiveAvatar(user),
    customAvatarUrl: user.customAvatarUrl,
    googleAvatarUrl: user.googleAvatarUrl,
    githubAvatarUrl: user.githubAvatarUrl,
    bio: (user as any).bio || "",
    competitiveRating: user.competitiveRating ?? 1200,
    highestRating: user.highestRating ?? 1200,
    division: user.division ?? "Intermediate",
    ratedContestCount: user.ratedContestCount ?? 0,
  };
}


export class AuthService {
  private sessionRepo: SessionRepository;
  private emailService: EmailService;

  constructor(sessionRepo = new SessionRepository(), emailService = new EmailService()) {
    this.sessionRepo = sessionRepo;
    this.emailService = emailService;
  }

  /**
   * Register a new player account.
   * Enforces least-privileged role ('user'/'player'), hashes password with bcrypt,
   * and relies on MongoDB unique indexes to prevent duplicate accounts.
   */
  async register(input: RegisterRequest): Promise<UserProfileDto> {
    const normalizedEmail = input.email.toLowerCase().trim();
    const hashedPassword = await bcrypt.hash(input.password, 12);

    const firstName = input.firstName?.trim() || input.username?.trim() || "Player";
    const lastName = input.lastName?.trim() || "";
    const username = input.username?.trim();

    try {
      const user = await User.create({
        firstName,
        lastName,
        username,
        email: normalizedEmail,
        password: hashedPassword,
        role: "user" as UserRole, // Never accept admin/privileged role from user input
        accountStatus: "active",
        authProvider: "email",
        isEmailVerified: false,
        isPhoneVerified: false,
        kycStatus: "unsubmitted",
      });

      logger.info({ userId: user._id, email: normalizedEmail }, "User registered successfully");
      return toUserProfileDto(user as IUser & { _id: any });
    } catch (err: any) {
      if (err.code === 11000 || err.name === "MongoServerError") {
        // Safe generic conflict response without leaking detailed internal account state
        throw new ConflictError("An account with this email or username already exists");
      }
      throw err;
    }
  }

  /**
   * Authenticate user credentials and establish an authoritative SessionFamily.
   */
  async login(
    input: LoginRequest,
    context: SessionContext = "player",
    ip?: string,
    userAgent?: string
  ): Promise<{
    user: UserProfileDto;
    accessToken: string;
    rawRefreshToken: string;
    familyId: string;
  }> {
    const loginIdentifier = input.login.trim().toLowerCase();

    // Query user by email or username, explicitly selecting password hash
    const user = (await User.findOne({
      $or: [{ email: loginIdentifier }, { username: loginIdentifier }],
    })
      .select("+password")
      .read("primary")
      .exec()) as (IUser & { _id: any; password?: string }) | null;

    if (!user || !user.password) {
      // Generic error response to prevent user enumeration
      throw new UnauthorizedError("Invalid email or password");
    }

    const isMatch = await bcrypt.compare(input.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedError("Invalid email or password");
    }

    // Enforce account status
    if (user.accountStatus === "banned") {
      throw new ForbiddenError("Account has been banned");
    }
    if (user.accountStatus === "inactive") {
      throw new ForbiddenError("Account is inactive");
    }

    // Role check for admin context
    if (context === "admin" && user.role !== "admin") {
      throw new UnauthorizedError("Invalid administrator credentials");
    }

    // Generate SessionFamily and opaque single-use refresh token
    const familyId = crypto.randomUUID();
    const rawRefreshToken = generateOpaqueRefreshToken();
    const tokenHash = hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.sessionRepo.createInitialSession({
      userId: user._id,
      familyId,
      context,
      tokenHash,
      expiresAt,
      userAgent,
      ipAddress: ip,
    });

    const username =
      user.username ||
      (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
      "player";

    const accessToken = generateAccessToken({
      userId: user._id.toString(),
      username,
      role: user.role,
      familyId,
      context,
    });

    // Update lastLoginAt
    await User.findByIdAndUpdate(user._id, { $set: { lastLoginAt: new Date() } });

    return {
      user: toUserProfileDto(user),
      accessToken,
      rawRefreshToken,
      familyId,
    };
  }

  /**
   * Rotate a single-use refresh token and issue a fresh access token.
   * Invariant: Zero grace window. Any replay of an already consumed token immediately revokes the family.
   */
  async refreshSession(
    rawRefreshToken: string,
    expectedContext: SessionContext
  ): Promise<{ accessToken: string; rawRefreshToken: string; familyId: string }> {
    if (!rawRefreshToken || typeof rawRefreshToken !== "string") {
      throw new UnauthorizedError("Refresh token is required");
    }

    const incomingHash = hashToken(rawRefreshToken);

    // Locate the token record
    const tokenRecord = await RefreshToken.findOne({ tokenHash: incomingHash }).read("primary").exec();

    if (!tokenRecord) {
      throw new UnauthorizedError("Invalid refresh token");
    }

    // 1. Replay Detection: If token is already consumed, revoke entire session family immediately
    if (tokenRecord.consumedAt !== null) {
      logger.warn(
        { familyId: tokenRecord.familyId },
        "Replay detection triggered: consumed refresh token presented. Revoking session family."
      );
      await this.sessionRepo.revokeSessionFamily(tokenRecord.familyId, "reuse_detected");
      throw new UnauthorizedError("Invalid or consumed refresh token. Session has been revoked.");
    }

    // 2. Expiry check
    if (tokenRecord.expiresAt <= new Date()) {
      throw new UnauthorizedError("Refresh token has expired");
    }

    // 3. Authoritatively verify session family
    const verification = await this.sessionRepo.verifySessionFamily(
      tokenRecord.familyId,
      expectedContext
    );
    if (!verification.isValid || !verification.family) {
      throw new UnauthorizedError("Session has expired, been revoked, or context mismatch");
    }

    // 4. Atomic rotation in MongoDB transaction
    const newRawRefreshToken = generateOpaqueRefreshToken();
    const newGeneratedTokenHash = hashToken(newRawRefreshToken);
    const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    const rotationResult = await this.sessionRepo.rotateRefreshToken({
      incomingTokenHash: incomingHash,
      newGeneratedTokenHash,
      familyId: tokenRecord.familyId,
      newExpiresAt,
      expectedContext,
      expectedUserId: verification.family.userId,
    });

    if (!rotationResult.success) {
      if (rotationResult.status === "reuse_detected") {
        await this.sessionRepo.revokeSessionFamily(tokenRecord.familyId, "reuse_detected");
        throw new UnauthorizedError("Replay detected during rotation. Session has been revoked.");
      }
      if (rotationResult.status === "context_mismatch") {
        throw new UnauthorizedError("Session context mismatch");
      }
      throw new UnauthorizedError("Refresh token rotation failed. Please log in again.");
    }

    // 5. Authoritatively verify account status
    const user = (await User.findById(verification.family.userId)
      .read("primary")
      .exec()) as (IUser & { _id: any }) | null;

    if (!user || user.deletedAt) {
      throw new UnauthorizedError("Account not found");
    }
    if (user.accountStatus === "banned" || user.accountStatus === "inactive") {
      throw new ForbiddenError("Account is not in active standing");
    }

    const username =
      user.username ||
      (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
      "player";

    const accessToken = generateAccessToken({
      userId: user._id.toString(),
      username,
      role: user.role,
      familyId: tokenRecord.familyId,
      context: expectedContext,
    });

    return {
      accessToken,
      rawRefreshToken: newRawRefreshToken,
      familyId: tokenRecord.familyId,
    };
  }

  /**
   * Revoke an active session family on logout.
   */
  async logout(familyId: string): Promise<boolean> {
    return this.sessionRepo.revokeSessionFamily(familyId, "logout");
  }

  /**
   * Administrative revocation of a session family.
   * Asserts that the family exists in MongoDB before executing revocation.
   */
  async adminRevokeSession(familyId: string): Promise<boolean> {
    const existingFamily = await SessionFamily.findOne({ familyId }).read("primary").exec();
    if (!existingFamily) {
      throw new NotFoundError(`Session family '${familyId}' not found`);
    }

    if (existingFamily.revokedAt !== null) {
      return false; // Already revoked
    }

    return this.sessionRepo.revokeSessionFamily(familyId, "admin_revocation");
  }

  /**
   * Retrieve current user profile authoritatively.
   */
  async getCurrentUser(userId: string): Promise<UserProfileDto> {
    const user = (await User.findById(userId)
      .read("primary")
      .exec()) as (IUser & { _id: any }) | null;

    if (!user || user.deletedAt) {
      throw new UnauthorizedError("Account not found");
    }

    return toUserProfileDto(user);
  }

  /**
   * Update profile fields (first/last name, username, avatar).
   */
  async updateProfile(
    userId: string,
    updates: { firstName?: string; lastName?: string; username?: string; avatarUrl?: string; bio?: string }
  ): Promise<UserProfileDto> {
    const user = await User.findById(userId).read("primary").exec();
    if (!user || user.deletedAt) {
      throw new NotFoundError("User not found");
    }

    if (updates.firstName !== undefined) user.firstName = updates.firstName.trim();
    if (updates.lastName !== undefined) user.lastName = updates.lastName.trim();
    if (updates.avatarUrl !== undefined) {
      const trimmed = updates.avatarUrl.trim();
      user.customAvatarUrl = trimmed || undefined;
      user.avatarUrl = getEffectiveAvatar(user);
    }
    if (updates.bio !== undefined) user.bio = updates.bio.trim();
    if (updates.username !== undefined && updates.username.trim() !== user.username) {
      const existing = await User.findOne({ username: updates.username.trim() });
      if (existing && existing._id.toString() !== userId) {
        throw new ConflictError("Username is already taken");
      }
      user.username = updates.username.trim();
    }

    await user.save();
    return toUserProfileDto(user as IUser & { _id: any });
  }

  /**
   * Change user password with current password verification.
   */
  async changePassword(
    userId: string,
    currentPass: string,
    newPass: string
  ): Promise<void> {
    const user = await User.findById(userId).select("+password").read("primary").exec();
    if (!user || !user.password) {
      throw new NotFoundError("User not found");
    }

    const isMatch = await bcrypt.compare(currentPass, user.password);
    if (!isMatch) {
      throw new BadRequestError("Current password is incorrect");
    }

    user.password = await bcrypt.hash(newPass, 12);
    await user.save();
  }

  /**
   * Request a secure password reset link.
   * Security Invariants:
   * 1. Returns a consistent generic response for existing and non-existent accounts (anti-enumeration).
   * 2. Accounts using Google-only sign-in are notified via email to use Google sign-in.
   * 3. One-time crypto token is generated and only its SHA-256 hash is persisted.
   * 4. Token has a 15-minute expiration window.
   * 5. Construct links using trusted app origin (FRONTEND_URL), never untrusted request headers.
   */
  async requestPasswordReset(
    email: string,
    clientIp?: string
  ): Promise<{ success: boolean; message: string }> {
    const normalizedEmail = email.toLowerCase().trim();
    const GENERIC_RESPONSE = {
      success: true,
      message:
        "If an account with that email exists, password reset instructions have been sent to your email address.",
    };

    const user = (await User.findOne({ email: normalizedEmail })
      .read("primary")
      .exec()) as (IUser & { _id: any }) | null;

    if (!user || user.deletedAt || user.accountStatus === "banned") {
      logger.info(
        { email: normalizedEmail, reason: "user_not_found_or_ineligible" },
        "Password reset requested for non-existent or ineligible account (generic response returned)"
      );
      return GENERIC_RESPONSE;
    }

    // Google-only account without local password
    if (user.authProvider === "google" && !user.password) {
      logger.info(
        { userId: user._id, email: normalizedEmail },
        "Password reset requested for Google-only account; sending Google sign-in guidance"
      );
      try {
        await this.emailService.sendGoogleAccountNoticeEmail(normalizedEmail, user.firstName);
      } catch (emailErr: any) {
        logger.error({ userId: user._id, err: emailErr?.message }, "Failed to deliver Google account notice email");
      }
      return GENERIC_RESPONSE;
    }

    // Generate 256-bit cryptographically secure random token
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    // Invalidate any existing unused reset tokens for this user
    await PasswordResetToken.updateMany(
      { userId: user._id, consumedAt: null },
      { $set: { consumedAt: new Date() } }
    );

    // Save token record with hash
    await PasswordResetToken.create({
      userId: user._id,
      tokenHash,
      expiresAt,
      ipAddress: clientIp,
    });

    const env = getEnv();
    const frontendUrl =
      env.FRONTEND_URL || (env.CORS_ORIGINS && env.CORS_ORIGINS[0]) || "http://localhost:3000";
    const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    try {
      await this.emailService.sendPasswordResetEmail(normalizedEmail, resetUrl, user.firstName);
      logger.info({ userId: user._id }, "Password reset token generated and email dispatched");
    } catch (emailErr: any) {
      logger.error({ userId: user._id, err: emailErr?.message }, "Failed to deliver password reset email");
    }

    return GENERIC_RESPONSE;
  }

  /**
   * Reset user password using a verified one-time token.
   * Security Invariants:
   * 1. Token must match SHA-256 hash, be unconsumed, and not expired.
   * 2. Atomic single-use consumption prevents race conditions and replay attacks.
   * 3. Password hashed with bcrypt (salt rounds: 12).
   * 4. Authoritatively revokes all active SessionFamilies for this user.
   * 5. Sends confirmation notice email to the account owner.
   */
  async resetPassword(
    token: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    if (!token || typeof token !== "string" || token.length < 32) {
      throw new BadRequestError("Invalid or malformed password reset token");
    }

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
      throw new BadRequestError("Password must be at least 8 characters long");
    }

    const tokenHash = crypto.createHash("sha256").update(token.trim()).digest("hex");

    // Atomic claim of reset token
    const resetRecord = await PasswordResetToken.findOneAndUpdate(
      {
        tokenHash,
        consumedAt: null,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: { consumedAt: new Date() },
      },
      { new: true }
    )
      .read("primary")
      .exec();

    if (!resetRecord) {
      throw new BadRequestError(
        "Invalid, expired, or already used password reset token. Please request a new link."
      );
    }

    const user = await User.findById(resetRecord.userId).select("+password").read("primary").exec();
    if (!user || user.deletedAt || user.accountStatus === "banned" || user.accountStatus === "inactive") {
      throw new BadRequestError("Account is not eligible for password reset");
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    user.password = hashedPassword;
    await user.save();

    // Revoke all existing sessions for this user across all devices
    await this.sessionRepo.revokeAllUserSessions(user._id, "password_reset");

    // Send confirmation email safely
    try {
      await this.emailService.sendPasswordChangedEmail(user.email, user.firstName);
    } catch (emailErr: any) {
      logger.error({ userId: user._id, err: emailErr?.message }, "Failed to deliver password changed confirmation email");
    }

    logger.info(
      { userId: user._id },
      "Password reset successfully completed and existing sessions revoked"
    );

    return {
      success: true,
      message: "Your password has been successfully reset. Please log in with your new password.",
    };
  }
}

