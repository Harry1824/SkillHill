import { describe, it, expect } from "vitest";
import {
  formatInr,
  COOKIE_NAMES,
  RegisterRequestSchema,
  KycSubmissionSchema,
  DepositRequestSchema,
  WithdrawalRequestSchema,
} from "@skillhill/contracts";
import { DEFAULT_SANDBOX_POLICY } from "../apps/judge-worker/src/sandbox/sandbox-types.js";

describe("Cross-Workspace Foundation & Contracts Smoke Test", () => {
  it("strictly enforces currency formatting in paise", () => {
    // 2,000 paise = ₹20
    expect(formatInr(2000)).toMatch(/₹\s*20/);
    // 150,000 paise = ₹1,500
    expect(formatInr(150000)).toMatch(/₹\s*1,500/);
    // 2,050 paise = ₹20.50
    expect(formatInr(2050)).toMatch(/₹\s*20\.5/);
  });

  it("verifies session cookie namespace separation (SEC-01 mitigation)", () => {
    expect(COOKIE_NAMES.USER_SESSION).toBe("sh_user_session");
    expect(COOKIE_NAMES.ADMIN_SESSION).toBe("sh_admin_session");
    expect(COOKIE_NAMES.USER_SESSION).not.toBe(COOKIE_NAMES.ADMIN_SESSION);
  });

  it("validates registration schemas with strict rules", () => {
    const valid = RegisterRequestSchema.safeParse({
      username: "alice_dev",
      email: "alice@example.com",
      password: "StrongPassword123!",
    });
    expect(valid.success).toBe(true);

    const invalidUsername = RegisterRequestSchema.safeParse({
      username: "al", // too short (<3)
      email: "alice@example.com",
      password: "StrongPassword123!",
    });
    expect(invalidUsername.success).toBe(false);
  });

  it("validates KYC formats (Indian PAN, Bank Account, IFSC)", () => {
    const validKyc = KycSubmissionSchema.safeParse({
      panNumber: "ABCDE1234F",
      bankAccountNumber: "123456789012",
      ifscCode: "HDFC0001234",
    });
    expect(validKyc.success).toBe(true);

    const invalidPan = KycSubmissionSchema.safeParse({
      panNumber: "12345ABCDE", // Bad PAN regex
      bankAccountNumber: "123456789012",
      ifscCode: "HDFC0001234",
    });
    expect(invalidPan.success).toBe(false);
  });

  it("validates wallet deposit and withdrawal limits in paise", () => {
    // Deposit minimum: 1,000 paise (₹10)
    expect(DepositRequestSchema.safeParse({ amountPaise: 999 }).success).toBe(false);
    expect(DepositRequestSchema.safeParse({ amountPaise: 1000 }).success).toBe(true);

    // Withdrawal minimum: 10,000 paise (₹100)
    expect(WithdrawalRequestSchema.safeParse({ amountPaise: 9999 }).success).toBe(false);
    expect(WithdrawalRequestSchema.safeParse({ amountPaise: 10000 }).success).toBe(true);
  });

  it("verifies default sandbox execution security bounds", () => {
    expect(DEFAULT_SANDBOX_POLICY.networkMode).toBe("none");
    expect(DEFAULT_SANDBOX_POLICY.readOnlyRoot).toBe(true);
    expect(DEFAULT_SANDBOX_POLICY.userUid).toBe(1000);
    expect(DEFAULT_SANDBOX_POLICY.memoryLimitMb).toBe(256);
    expect(DEFAULT_SANDBOX_POLICY.cpuQuota).toBe(1.0);
    expect(DEFAULT_SANDBOX_POLICY.capDrop).toEqual(["ALL"]);
    expect(DEFAULT_SANDBOX_POLICY.noNewPrivileges).toBe(true);
  });
});
