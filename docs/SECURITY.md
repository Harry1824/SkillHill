# SkillHill — Security Architecture & Mitigation Ledger

This document tracks the foundational security safeguards implemented in **Stage A** alongside planned mitigations for subsequent stages.

---

## 1. Audit Vulnerability Remediation Matrix

| Finding ID | Vulnerability Description | Severity | Remediation Strategy | Stage A Status |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | Session Cookie Collision between Web and Admin on Port 3000 | **Critical** | Separate cookie namespaces (`sh_user_session` vs. `sh_admin_session`) and consolidate into single Next.js app with route groups. | **Implemented in Foundation Contracts & Architecture** |
| **SEC-02** | Rate Limiter Fail-Closed Denial of Service when Redis Fails | **High** | Differentiate network errors from rate exceedances; fallback gracefully on Redis disruption. | **Designed into Architecture** |
| **SEC-03** | Raw JWT Token Exposure in Admin Login JSON Body | **High** | Strict cookie-only session issuance; never transmit JWTs in JSON bodies. | **Enforced in Response Schemas** |
| **SEC-04** | Insecure OAuth Account Linking (Pre-Account Takeover) | **High** | Prohibit automatic account linking for unverified email accounts without prior password proof. | **Documented for Stage B Auth Implementation** |
| **SEC-05** | Plain-Text Decrypted KYC Data Exposure via REST Endpoint | **High** | Deprecate plaintext details endpoint; only return masked identifiers (`panLast4`). | **Enforced in Contract Schemas** |
| **SEC-06** | TOCTOU Race Condition in Contest Participant Cap | **Medium** | Atomic conditional decrement on Contest document (`currentParticipants < maxParticipants`). | **Planned for Contest Module** |
| **SEC-07** | Static Hardcoded Salt in Key Derivation for AES | **Medium** | Require raw 32-byte hex `ENCRYPTION_KEY` directly passed to `createCipheriv`. | **Validated in Zod Config** |
| **SEC-08** | Missing Audit Logging on Problem and Language Mutations | **Medium** | Enforce `auditService.log()` wrapper on all mutating administrative endpoints. | **Planned for Problem Module** |
| **SEC-09** | Non-Atomic Rate Limiter Window Key Expiry | **Medium** | Atomic Lua script or `SET NX EX` pattern in Redis limiter. | **Planned for Rate Limiter** |
| **SEC-10** | Missing `PAYMENT_ENABLED` Guard on `/wallet/withdraw` | **Low** | Strict `if (!env.PAYMENT_ENABLED)` check on withdrawal requests. | **Enforced in Wallet Contract** |
| **SEC-11** | Shared Docker Engine Socket in Public API Process | **Low** | Decouple code execution to an isolated `apps/judge-worker` daemon. | **Separated into Autonomous Package** |

---

## 2. Foundational Controls Implemented in Stage A

1. **Defensive Environment Parsing (`apps/api/src/config/env.ts`)**:
   - Production startup is rejected immediately if insecure fallback secrets are used.
2. **Security Headers (`apps/api/src/middleware/security.ts` & `apps/web/next.config.mjs`)**:
   - Strict Content Security Policy (CSP).
   - `X-Frame-Options: DENY` (anti-clickjacking).
   - `X-Content-Type-Options: nosniff`.
   - Strict Referrer Policy: `strict-origin-when-cross-origin`.
3. **CORS Allowlist (`apps/api/src/middleware/security.ts`)**:
   - Explicit comma-separated origins allowlist; permissive `*` wildcards are blocked.
4. **Structured Logging with Redaction (`apps/api/src/infrastructure/logger.ts`)**:
   - Automatic masking of passwords, JWT tokens, cookies, PAN numbers, bank accounts, and secrets in logs.
5. **Payload Size Restrictions**:
   - Express JSON and urlencoded body limits restricted to `1mb` to prevent payload-bomb Denial of Service.
6. **Code Sandbox Security Policy (`apps/judge-worker/src/sandbox/sandbox-types.ts`)**:
   - Containers strictly configured with `--network=none`, `--read-only`, non-root user UID 1000, 256MB memory cap, and dropped capabilities (`CapDrop: ["ALL"]`).
