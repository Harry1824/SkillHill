import { describe, it, expect } from "vitest";
import { User, SessionFamily, RefreshToken, UserKyc } from "./index.js";

describe("Mongoose Foundational Auth & Identity Models", () => {
  it("should declare User schema with appropriate enums and field constraints", () => {
    const user = new User({
      firstName: "Antigravity",
      lastName: "Developer",
      email: "DEV@SKILLHILL.DEV", // Must be converted to lowercase
      role: "user",
      accountStatus: "active",
      authProvider: "email",
    });

    const validationError = user.validateSync();
    expect(validationError).toBeUndefined();
    expect(user.email).toBe("dev@skillhill.dev");
    expect(user.role).toBe("user");
    expect(user.accountStatus).toBe("active");
  });

  it("should reject invalid User roles and account statuses", () => {
    const invalidUser = new User({
      firstName: "Bad",
      lastName: "User",
      email: "bad@skillhill.dev",
      role: "superadmin" as any, // Invalid enum value
      accountStatus: "deleted" as any, // Invalid enum value
    });

    const validationError = invalidUser.validateSync();
    expect(validationError).toBeDefined();
    expect(validationError?.errors["role"]).toBeDefined();
    expect(validationError?.errors["accountStatus"]).toBeDefined();
  });

  it("should configure User schema indexes with partial filter expressions for optional OAuth identities", () => {
    const indexes = User.schema.indexes();

    // Check unique email index
    const emailIndex = indexes.find(([fields]) => fields["email"] === 1);
    expect(emailIndex).toBeDefined();
    expect(emailIndex?.[1]?.unique).toBe(true);

    // Check partial filter index on googleId
    const googleIndex = indexes.find(([fields]) => fields["googleId"] === 1);
    expect(googleIndex).toBeDefined();
    expect(googleIndex?.[1]?.unique).toBe(true);
    expect(googleIndex?.[1]?.partialFilterExpression).toEqual({
      googleId: { $type: "string" },
    });

    // Check partial filter index on githubId
    const githubIndex = indexes.find(([fields]) => fields["githubId"] === 1);
    expect(githubIndex).toBeDefined();
    expect(githubIndex?.[1]?.unique).toBe(true);
    expect(githubIndex?.[1]?.partialFilterExpression).toEqual({
      githubId: { $type: "string" },
    });
  });

  it("should declare SessionFamily schema with explicit revocation reasons and context isolation", () => {
    const family = new SessionFamily({
      familyId: "fam_uuid_sample",
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      context: "player",
      revokedAt: null,
      revokedReason: null,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    expect(family.validateSync()).toBeUndefined();
    expect(family.context).toBe("player");
    expect(family.revokedAt).toBeNull();
  });

  it("should enforce valid SessionFamily revocation reasons when revoked", () => {
    const family = new SessionFamily({
      familyId: "fam_uuid_sample",
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      context: "admin",
      revokedAt: new Date(),
      revokedReason: "reuse_detected",
      expiresAt: new Date(),
    });

    expect(family.validateSync()).toBeUndefined();

    const invalidFamily = new SessionFamily({
      familyId: "fam_uuid_sample",
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      context: "admin",
      revokedReason: "arbitrary_unapproved_reason" as any,
      expiresAt: new Date(),
    });

    const error = invalidFamily.validateSync();
    expect(error?.errors["revokedReason"]).toBeDefined();
  });

  it("should declare RefreshToken schema for single-use token hashes", () => {
    const token = new RefreshToken({
      tokenHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      familyId: "fam_uuid_sample",
      consumedAt: null,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    expect(token.validateSync()).toBeUndefined();
    expect(token.consumedAt).toBeNull();
  });

  it("should declare UserKyc schema with masked display fields and exclude encrypted PII", () => {
    const kyc = new UserKyc({
      userId: "65f1a2b3c4d5e6f7a8b9c0d1",
      panEncrypted: "v1:iv:tag:cipher",
      panLast4: "1234",
      status: "pending",
    });

    expect(kyc.validateSync()).toBeUndefined();
    expect(kyc.panLast4).toBe("1234");
    expect(kyc.status).toBe("pending");

    // Verify encrypted fields have select: false in schema definition
    const panPath = UserKyc.schema.path("panEncrypted");
    expect(panPath.options.select).toBe(false);

    const bankPath = UserKyc.schema.path("bankAccountEncrypted");
    expect(bankPath.options.select).toBe(false);
  });
});
