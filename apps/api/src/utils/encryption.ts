import crypto from "crypto";
import { getEnv } from "../config/env.js";

export interface EncryptedPayload {
  keyVersion: string;
  iv: string; // 12 bytes hex
  authTag: string; // 16 bytes hex
  ciphertext: string; // hex
}

const CURRENT_KEY_VERSION = "v1";

/**
 * Resolves the 32-byte AES key corresponding to the specified key version.
 */
function getKeyForVersion(version: string): Buffer {
  const env = getEnv();

  // In production, multi-version keys can be provided via secret manager.
  // By default, version v1 uses ENCRYPTION_KEY from environment.
  if (version === "v1") {
    const rawKey = env.ENCRYPTION_KEY;
    if (!rawKey || rawKey.length < 32) {
      throw new Error("[SECURITY FATAL] ENCRYPTION_KEY must be a minimum of 32 characters.");
    }
    // If hex string (64 chars), parse as hex; otherwise hash to 32 bytes
    if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
      return Buffer.from(rawKey, "hex");
    }
    return crypto.createHash("sha256").update(rawKey).digest();
  }

  throw new Error(`[ENCRYPTION ERROR] Unsupported or unknown key version: ${version}`);
}

/**
 * Encrypt sensitive plaintext PII using authenticated AES-256-GCM.
 *
 * Security Invariants:
 * 1. 12-byte cryptographically random IV per encryption operation (never static).
 * 2. 16-byte authentication tag validating integrity and authenticity.
 * 3. Additional Authenticated Data (AAD) cryptographically binds ciphertext to the owning user ID.
 *
 * Serialized output format: "v1:<ivHex>:<authTagHex>:<ciphertextHex>"
 */
export function encryptPii(plaintext: string, aad?: string): string {
  if (!plaintext) {
    throw new Error("[ENCRYPTION ERROR] Cannot encrypt empty plaintext.");
  }

  const key = getKeyForVersion(CURRENT_KEY_VERSION);
  const iv = crypto.randomBytes(12); // Recommended 96-bit nonce for GCM

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  if (aad) {
    cipher.setAAD(Buffer.from(aad, "utf8"));
  }

  let ciphertext = cipher.update(plaintext, "utf8", "hex");
  ciphertext += cipher.final("hex");

  const authTag = cipher.getAuthTag().toString("hex");
  const ivHex = iv.toString("hex");

  return `${CURRENT_KEY_VERSION}:${ivHex}:${authTag}:${ciphertext}`;
}

/**
 * Decrypt an AES-256-GCM serialized ciphertext.
 * Throws an error if ciphertext, IV, authTag, or AAD has been tampered with.
 */
export function decryptPii(serializedCiphertext: string, aad?: string): string {
  if (!serializedCiphertext || !serializedCiphertext.includes(":")) {
    throw new Error("[ENCRYPTION ERROR] Invalid serialized ciphertext format.");
  }

  const parts = serializedCiphertext.split(":");
  if (parts.length !== 4) {
    throw new Error("[ENCRYPTION ERROR] Malformed ciphertext structure. Expected 4 segments (version:iv:tag:cipher).");
  }

  const [version, ivHex, authTagHex, ciphertextHex] = parts;

  const key = getKeyForVersion(version);
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");

  if (iv.length !== 12) {
    throw new Error("[ENCRYPTION ERROR] Invalid IV length. Expected 12 bytes.");
  }
  if (authTag.length !== 16) {
    throw new Error("[ENCRYPTION ERROR] Invalid AuthTag length. Expected 16 bytes.");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  if (aad) {
    decipher.setAAD(Buffer.from(aad, "utf8"));
  }

  let decrypted = decipher.update(ciphertextHex, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

// ============================================================================
// DATA MASKING HELPERS (FOR SAFE REST API DISPLAY - ZERO RAW PII TRANSMISSION)
// ============================================================================

/**
 * Mask an Indian PAN number (e.g. "ABCDE1234F" -> "******1234")
 */
export function maskPan(pan: string): string {
  if (!pan || pan.length < 4) {
    return "******";
  }
  const clean = pan.trim().toUpperCase();
  const last4 = clean.slice(-4);
  return `******${last4}`;
}

/**
 * Mask an Indian Bank Account Number (e.g. "123456789012" -> "******9012")
 */
export function maskBankAccount(accountNumber: string): string {
  if (!accountNumber || accountNumber.length < 4) {
    return "******";
  }
  const clean = accountNumber.trim();
  const last4 = clean.slice(-4);
  return `******${last4}`;
}

/**
 * Mask a UPI VPA (e.g. "developer@okhdfcbank" -> "de***@okhdfcbank")
 */
export function maskUpi(upiId: string): string {
  if (!upiId || !upiId.includes("@")) {
    return "***@***";
  }
  const [handle, psp] = upiId.trim().split("@");
  if (handle.length <= 2) {
    return `${handle}***@${psp}`;
  }
  const prefix = handle.slice(0, 2);
  return `${prefix}***@${psp}`;
}
