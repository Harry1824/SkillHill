import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { User } from "./models/user.model.js";
import { PasswordResetToken } from "./models/password-reset-token.model.js";
import { SessionFamily } from "./models/session-family.model.js";
import { EmailService } from "./services/email.service.js";

describe("Password Recovery & Security Lifecycle Integration Tests", () => {
  const app = createApp();
  let testUserEmail: string;
  let googleUserEmail: string;
  let testUserId: string;

  beforeAll(async () => {
    await connectMongo();

    const uniqueSuffix = Date.now();
    testUserEmail = `reset.tester.${uniqueSuffix}@example.com`;
    googleUserEmail = `google.tester.${uniqueSuffix}@example.com`;

    // 1. Create standard player account with local password
    const hashedPassword = await bcrypt.hash("InitialPass@123", 12);
    const user = await User.create({
      firstName: "Reset",
      lastName: "Tester",
      username: `resettester_${uniqueSuffix}`,
      email: testUserEmail,
      password: hashedPassword,
      role: "user",
      accountStatus: "active",
      authProvider: "email",
      isEmailVerified: true,
    });
    testUserId = user._id.toString();

    // 2. Create Google-only user without local password
    await User.create({
      firstName: "Google",
      lastName: "Player",
      username: `googletester_${uniqueSuffix}`,
      email: googleUserEmail,
      role: "user",
      accountStatus: "active",
      authProvider: "google",
      googleId: `google_id_${uniqueSuffix}`,
      isEmailVerified: true,
    });
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $in: [testUserEmail, googleUserEmail] } });
    await PasswordResetToken.deleteMany({ userId: testUserId });
    await disconnectMongo();
  });

  beforeEach(() => {
    EmailService.clearSentEmails();
  });

  describe("POST /api/auth/forgot-password", () => {
    it("should reject request missing CSRF protection header", async () => {
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .set("Origin", "http://localhost:3000")
        .send({ email: testUserEmail });

      expect(res.status).toBe(403);
    });

    it("should reject request with untrusted origin", async () => {
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .set("Origin", "http://malicious-phishing.com")
        .set("X-SkillHill-Client", "1")
        .send({ email: testUserEmail });

      expect(res.status).toBe(403);
    });

    it("should reject malformed email with 400 validation error", async () => {
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({ email: "not-an-email" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("should enforce anti-enumeration: return identical generic message for non-existent account without creating token", async () => {
      const nonExistentEmail = "nonexistent.random.user.999@example.com";
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({ email: nonExistentEmail });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain("If an account with that email exists");

      const sentEmails = EmailService.getSentEmails();
      expect(sentEmails.find((e) => e.to === nonExistentEmail)).toBeUndefined();
    });

    it("should return identical generic message for Google-only account and send Google notice instead of password token", async () => {
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({ email: googleUserEmail });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain("If an account with that email exists");

      // No PasswordResetToken record should be generated for Google-only account
      const googleUser = await User.findOne({ email: googleUserEmail });
      const tokenRecord = await PasswordResetToken.findOne({ userId: googleUser!._id });
      expect(tokenRecord).toBeNull();

      // Email service should dispatch guidance to sign in with Google
      const sentEmails = EmailService.getSentEmails();
      const email = sentEmails.find((e) => e.to === googleUserEmail);
      expect(email).toBeDefined();
      expect(email?.subject).toContain("SkillHill Sign-In Instructions");
      expect(email?.text).toContain("Google Sign-In");
    });

    it("should successfully generate token and dispatch reset email for valid player account", async () => {
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({ email: testUserEmail });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain("If an account with that email exists");

      // Verify token record in database
      const tokenRecord = await PasswordResetToken.findOne({
        userId: testUserId,
        consumedAt: null,
      }).sort({ createdAt: -1 });

      expect(tokenRecord).toBeDefined();
      expect(tokenRecord?.tokenHash).toBeDefined();
      expect(tokenRecord?.tokenHash.length).toBe(64); // SHA-256
      expect(tokenRecord?.expiresAt.getTime()).toBeGreaterThan(Date.now());

      // Verify email was dispatched with reset link containing raw token
      const sentEmails = EmailService.getSentEmails();
      const resetEmail = sentEmails.find((e) => e.to === testUserEmail);
      expect(resetEmail).toBeDefined();
      expect(resetEmail?.subject).toContain("Reset your SkillHill password");
      expect(resetEmail?.text).toContain("/reset-password?token=");
    });
  });

  describe("POST /api/auth/reset-password", () => {
    it("should reject request with short password (< 8 chars)", async () => {
      const res = await request(app)
        .post("/api/auth/reset-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          token: "valid_looking_token_that_is_long_enough_1234567890",
          password: "short",
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("should reject invalid or non-existent token with 400 Bad Request", async () => {
      const fakeToken = crypto.randomBytes(32).toString("hex");
      const res = await request(app)
        .post("/api/auth/reset-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          token: fakeToken,
          password: "BrandNewPassword@999",
        });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Invalid, expired, or already used");
    });

    it("should reject expired token", async () => {
      const expiredRawToken = crypto.randomBytes(32).toString("hex");
      const expiredHash = crypto.createHash("sha256").update(expiredRawToken).digest("hex");

      await PasswordResetToken.create({
        userId: testUserId,
        tokenHash: expiredHash,
        expiresAt: new Date(Date.now() - 60000), // 1 minute in the past
      });

      const res = await request(app)
        .post("/api/auth/reset-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          token: expiredRawToken,
          password: "BrandNewPassword@999",
        });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Invalid, expired, or already used");
    });

    it("should successfully reset password with valid token, update hash, and revoke existing sessions", async () => {
      // 1. Establish an active session family for test player
      const activeFamily = await SessionFamily.create({
        familyId: `fam_${Date.now()}`,
        userId: testUserId,
        context: "player",
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86400000),
      });

      // 2. Generate a valid active reset token
      const validRawToken = crypto.randomBytes(32).toString("hex");
      const validHash = crypto.createHash("sha256").update(validRawToken).digest("hex");

      await PasswordResetToken.create({
        userId: testUserId,
        tokenHash: validHash,
        expiresAt: new Date(Date.now() + 900000), // 15 mins
      });

      const newSecretPassword = "FreshSuperSecurePassword@2026";

      // 3. Submit reset password
      const res = await request(app)
        .post("/api/auth/reset-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          token: validRawToken,
          password: newSecretPassword,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain("successfully reset");

      // 4. Assert token was atomically marked consumed
      const consumedRecord = await PasswordResetToken.findOne({ tokenHash: validHash });
      expect(consumedRecord?.consumedAt).not.toBeNull();

      // 5. Assert user password was updated and old password no longer verifies
      const user = await User.findById(testUserId).select("+password");
      const oldPassMatches = await bcrypt.compare("InitialPass@123", user!.password!);
      const newPassMatches = await bcrypt.compare(newSecretPassword, user!.password!);
      expect(oldPassMatches).toBe(false);
      expect(newPassMatches).toBe(true);

      // 6. Assert user's active session family was revoked with reason 'password_reset'
      const updatedFamily = await SessionFamily.findOne({ familyId: activeFamily.familyId });
      expect(updatedFamily?.revokedAt).not.toBeNull();
      expect(updatedFamily?.revokedReason).toBe("password_reset");

      // 7. Verify confirmation email was dispatched
      const sentEmails = EmailService.getSentEmails();
      const changeEmail = sentEmails.find((e) => e.to === testUserEmail);
      expect(changeEmail).toBeDefined();
      expect(changeEmail?.subject).toContain("password has been changed");

      // 8. Replay protection: Submitting the exact same token a second time must FAIL
      const replayRes = await request(app)
        .post("/api/auth/reset-password")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          token: validRawToken,
          password: "AnotherPassword@999",
        });

      expect(replayRes.status).toBe(400);
      expect(replayRes.body.error.message).toContain("Invalid, expired, or already used");
    });
  });
});
