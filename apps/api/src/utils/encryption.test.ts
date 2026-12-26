import { describe, it, expect } from "vitest";
import { encryptPii, decryptPii, maskPan, maskBankAccount, maskUpi } from "./encryption.js";

describe("KYC Encryption & Masking Utilities (AES-256-GCM)", () => {
  const samplePan = "ABCDE1234F";
  const sampleBank = "987654321012";
  const sampleUpi = "player@okhdfcbank";
  const userId = "65f1a2b3c4d5e6f7a8b9c0d1";

  it("should encrypt and decrypt plaintext accurately using user ID as AAD", () => {
    const encrypted = encryptPii(samplePan, userId);

    expect(encrypted).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/);
    expect(encrypted).not.toContain(samplePan);

    const decrypted = decryptPii(encrypted, userId);
    expect(decrypted).toBe(samplePan);
  });

  it("should generate a unique random IV on every encryption call (never static)", () => {
    const enc1 = encryptPii(samplePan, userId);
    const enc2 = encryptPii(samplePan, userId);

    expect(enc1).not.toBe(enc2);

    const iv1 = enc1.split(":")[1];
    const iv2 = enc2.split(":")[1];
    expect(iv1).not.toBe(iv2);
  });

  it("should detect ciphertext tampering and throw an error", () => {
    const encrypted = encryptPii(sampleBank, userId);
    const parts = encrypted.split(":");
    // Tamper with the last hex character of ciphertext
    const tamperedCipher = parts[3].slice(0, -1) + (parts[3].endsWith("a") ? "b" : "a");
    const tamperedPayload = `${parts[0]}:${parts[1]}:${parts[2]}:${tamperedCipher}`;

    expect(() => decryptPii(tamperedPayload, userId)).toThrow();
  });

  it("should detect authentication tag tampering and throw an error", () => {
    const encrypted = encryptPii(sampleBank, userId);
    const parts = encrypted.split(":");
    // Tamper with authentication tag
    const tamperedTag = "00000000000000000000000000000000";
    const tamperedPayload = `${parts[0]}:${parts[1]}:${tamperedTag}:${parts[3]}`;

    expect(() => decryptPii(tamperedPayload, userId)).toThrow();
  });

  it("should detect AAD mismatch (user ID binding) and throw an error", () => {
    const encrypted = encryptPii(samplePan, "user_alice");

    // Attempting to decrypt with a different user's ID as AAD must fail
    expect(() => decryptPii(encrypted, "user_bob")).toThrow();
  });

  it("should mask PAN numbers displaying only the last 4 characters", () => {
    expect(maskPan("ABCDE1234F")).toBe("******234F");
    expect(maskPan("")).toBe("******");
  });

  it("should mask Bank Account numbers displaying only the last 4 characters", () => {
    expect(maskBankAccount("123456789012")).toBe("******9012");
    expect(maskBankAccount("")).toBe("******");
  });

  it("should mask UPI IDs preserving the PSP handle", () => {
    expect(maskUpi("developer@okhdfcbank")).toBe("de***@okhdfcbank");
    expect(maskUpi("ab@okhdfcbank")).toBe("ab***@okhdfcbank");
    expect(maskUpi("invalid")).toBe("***@***");
  });
});
