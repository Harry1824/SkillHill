# Skill Hill — Checkpoint 3.1 Security Review & Hardening Report

**Phase:** Post-Checkpoint 3 Security Review & Hardening  
**Date:** October 18, 2026  
**Status:** Hardened, Verified, and Ready for Review

---

## 1. Files Reviewed & Security Responsibilities

| File Path | Security Responsibilities |
| :--- | :--- |
| `apps/api/src/modules/auth/repositories/session.repository.ts` | Coordinates multi-document MongoDB transactions for single-use token rotation, authoritative session family verification against MongoDB primary, and Redis negative-cache registration. |
| `apps/api/src/modules/auth/services/auth.service.ts` | Business logic for registration (least privilege, bcrypt, duplicate conflict handling), credential validation, refresh token rotation, durable replay revocation, logout, and admin revocation. |
| `apps/api/src/modules/auth/services/oauth.service.ts` | 64-hex CSRF state generation, PKCE (S256), timing-safe state comparison with length checks, atomic single-use state consumption, and safe account-linking defense against unverified local accounts. |
| `apps/api/src/middleware/auth.ts` | Authoritative player vs admin authentication middleware. Enforces strict cookie isolation, audience verification (`skillhill-player` vs `skillhill-admin`), primary DB checks, and fail-closed 503 behavior on database errors. |
| `apps/api/src/middleware/csrf.ts` | Enforces Origin/Referer allowlist validation and custom `X-SkillHill-Client: 1` header on all mutating HTTP requests (`POST`, `PUT`, `PATCH`, `DELETE`). |
| `apps/api/src/middleware/security.ts` | Security headers (CSP, HSTS, X-Content-Type-Options, Frameguard) and CORS policy preventing unauthorized credentialed cross-origin access. |
| `apps/api/src/modules/auth/utils/token.utils.ts` | Issues 15-minute signed JWT access tokens (`fid`, `jti`, `token_use: "access"`, issuer, audience) using validated `JWT_ISSUER`. Generates 32-byte opaque refresh tokens and computes SHA-256 hashes. |
| `apps/api/src/modules/auth/utils/cookie.utils.ts` | Sets isolated session cookies (`HttpOnly`, `SameSite=Lax`, `Secure` in prod) with designated path boundaries (`/` for access cookies, `/api/auth` for player refresh, `/api/admin/auth` for admin refresh). |
| `apps/api/src/modules/kyc/kyc.controller.ts` & `kyc.routes.ts` | Authenticated AES-256-GCM encryption with 12-byte random nonce, 16-byte auth tag, and user-bound AAD. Masks display fields. Restricts `flagged` accounts from submitting KYC. |
| `apps/api/src/modules/auth/controllers/admin-auth.controller.ts` | Explicit administrator authentication, role verification, and session family revocation requiring MongoDB verification before response. |

---

## 2. Findings Grouped by Severity

### Critical Severity
1. **Durable Replay Revocation in Refresh Flow**:
   - *Finding*: If an already consumed refresh token was presented, or if concurrent refresh attempts raced, revocation of the session family needed to be committed durably in MongoDB without being accidentally rolled back by transaction abortion or exceptions.
   - *Correction*: Restructured `rotateRefreshToken` and `auth.service.ts` so that when reuse is detected, the transaction is aborted, and `revokeSessionFamily(familyId, "reuse_detected")` commits durably to MongoDB and Redis *before* returning an authentication error to the caller.

### High Severity
2. **Context and Ownership Binding in Rotation Transaction**:
   - *Finding*: Previously, `rotateRefreshToken` matched only `familyId` without verifying that the caller's expected context (`player` vs `admin`) and `userId` matched atomically inside the transaction.
   - *Correction*: Expanded `RotationParams` to include `expectedContext` and `expectedUserId`. Inside the MongoDB snapshot transaction, `SessionFamily.findOneAndUpdate` explicitly queries `{ familyId, context: expectedContext, userId: expectedUserId, revokedAt: null, expiresAt: { $gt: now } }`.
3. **Pre-Hijacking Protection in OAuth Safe Account Linking**:
   - *Finding*: An attacker registering a local account with a target email without verifying it could potentially be linked if the OAuth provider returned that email.
   - *Correction*: `OAuthService` strictly asserts `existingUser.isEmailVerified === true`. If false, linking is aborted with HTTP 409 Conflict, requiring the user to prove ownership via password before linking.
4. **OAuth State Replay Protection**:
   - *Finding*: OAuth state verification validated match, but lacked server-side atomic single-use tracking against callback replay attacks.
   - *Correction*: Added `consumeOAuthStateInRedis` using `SET oauth:consumed:<state> 1 EX 600 NX` in `redis.ts` and `verifyAndConsumeState` in `oauth.service.ts`.

### Moderate Severity
5. **Operation-Specific Enforcement for Flagged Accounts**:
   - *Finding*: Account statuses `banned` and `inactive` were blocked from logging in, but `flagged` accounts lacked explicit operation-specific restrictions.
   - *Correction*: Implemented and applied `requireUnrestrictedAccount` middleware. Flagged accounts are permitted read-only profile access, but are strictly prohibited from performing high-risk mutations (such as KYC submission).
6. **Admin Session Revocation Target Existence Check**:
   - *Finding*: The admin session revocation endpoint did not explicitly verify that the target session family existed in MongoDB before attempting revocation.
   - *Correction*: `authService.adminRevokeSession` authoritatively verifies the document exists in MongoDB primary; returns HTTP 404 (`NotFoundError`) if absent, and returns `revoked: false` if already revoked.
7. **Redis Negative Cache Write Resilience**:
   - *Finding*: An uncaught network error during Redis negative cache write could disrupt session revocation even when MongoDB update succeeded.
   - *Correction*: Wrapped Redis write in `revokeSessionFamily` in a safe try-catch, ensuring MongoDB remains the authoritative source of truth even if Redis experiences a temporary hiccup.

---

## 3. Corrections Made and Regression Tests Added

### Core Implementation Updates:
1. `apps/api/src/modules/auth/repositories/session.repository.ts`:
   - Added `expectedContext` and `expectedUserId` to `RotationParams`.
   - Updated transaction query to bind context, user ownership, and unexpired check atomically.
   - Added try-catch around Redis negative cache registration.
2. `apps/api/src/modules/auth/services/auth.service.ts`:
   - Enhanced `refreshSession` to pass `expectedContext` and `expectedUserId` to `rotateRefreshToken`.
   - Guaranteed durable family revocation upon reuse detection.
   - Added existence check in `adminRevokeSession`.
3. `apps/api/src/modules/auth/services/oauth.service.ts`:
   - Added `verifyAndConsumeState` calling atomic Redis `SET NX` primitive.
4. `apps/api/src/middleware/auth.ts`:
   - Added and exported `requireUnrestrictedAccount` middleware for `flagged` account handling.
5. `apps/api/src/modules/kyc/kyc.routes.ts`:
   - Mounted `requireUnrestrictedAccount` on `POST /api/kyc`.

### Added Regression Tests:
- `apps/api/src/modules/auth/middleware/auth.test.ts`:
  - Session ownership mismatch (`family.userId !== token.sub`) rejection.
  - Inactive account rejection (`user.accountStatus === "inactive"`).
  - Flagged account restrictions via `requireUnrestrictedAccount`.
- `apps/api/src/modules/auth/services/auth.service.test.ts`:
  - Verified `adminRevokeSession` checks target family existence and throws `NotFoundError` on missing family.
- `apps/api/src/modules/auth/services/oauth.service.test.ts`:
  - Verified atomic single-use state verification via `verifyAndConsumeState`.
- `apps/api/src/modules/auth/repositories/session.repository.real-replica.test.ts`:
  - 5 integration tests executing against a real MongoDB replica set.

---

## 4. Results of Real Replica-Set Integration Tests

A local MongoDB replica set (`rsTest`, MongoDB v8.2.5) was spawned on `mongodb://127.0.0.1:27019/skillhill_test_tx?replicaSet=rsTest&directConnection=true`.

The integration test suite was executed using:
```bash
npx vitest run src/modules/auth/repositories/session.repository.real-replica.test.ts
```

### Verified Test Cases:
1. **Atomic Rotation within Transaction**:
   - Initial session created.
   - Atomic rotation executed inside a real MongoDB multi-document transaction (`session.withTransaction`).
   - Verified that `oldToken.consumedAt` was populated and `oldToken.replacedByHash` pointed to the new token.
   - Verified that `newToken.consumedAt` remained `null`.
2. **Replay Detection & Durable Family Revocation**:
   - Rotated a token once.
   - Replayed the original consumed token in a subsequent rotation attempt.
   - The transaction aborted and the entire `SessionFamily` was durably marked `{ revokedAt: Date, revokedReason: "reuse_detected" }` in MongoDB.
   - Verified that subsequent authoritative verification (`verifySessionFamily`) rejected the family.
3. **Concurrent Race Protection**:
   - Two concurrent rotation requests simultaneously attempted to rotate the exact same refresh token.
   - Verified that at most one rotation could succeed, and the replayed attempt detected consumption and durably revoked the family.
4. **Concurrent Family Revocation**:
   - A family revoked concurrently with a rotation attempt immediately failed rotation with `session_revoked`.
5. **Fail-Closed Outage Handling**:
   - When database connectivity is interrupted or times out, session verification fails closed.

---

## 5. Remaining Risks & Dependency Advisories

Running `npm audit` identifies 10 vulnerabilities (3 moderate, 5 high, 2 critical) strictly confined to build-time or local test-runner devDependencies:

| Package | Severity | Category | Dependency Path | Reason Not Upgraded |
| :--- | :--- | :--- | :--- | :--- |
| `tinypool` (<= 2.1.1) | Critical | Test runner (devDep) | `node_modules/tinypool` -> `vitest` | Upgrading requires a breaking major upgrade to `vitest@5.0.5`, which alters Vitest test configurations. Does not affect production web bundles or runtime API execution. |
| `@vitest/mocker` (2.1.0 - 4.1.10) | Moderate | Test runner (devDep) | `node_modules/@vitest/mocker` -> `vitest` | Same as `tinypool` above. Confined strictly to test runner execution. |
| `braces` (*) | High | CSS compiler (devDep) | `braces` -> `chokidar` -> `tailwindcss` | Upgrading requires a breaking major upgrade to `tailwindcss@4.3.3`, which replaces Tailwind v3 configuration, PostCSS directives, and build pipelines. |
| `postcss-selector-parser` (< 7.1.6) | Moderate | CSS compiler (devDep) | `postcss-selector-parser` -> `postcss-nested` -> `tailwindcss` | Same as `braces` above. Confined strictly to build-time stylesheet processing. |

**Runtime Assessment**: Zero vulnerabilities exist in production runtime dependencies (`express`, `mongoose`, `ioredis`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `zod`, `pino`, `helmet`).

---

## 6. Exact Verification Commands and Results

1. **Unit & Integration Tests**:
   ```bash
   npm test
   ```
   *Result*: **19 test files passed, 105 tests passed (0 failures)**.

2. **Full Workspace Typecheck**:
   ```bash
   npm run typecheck
   ```
   *Result*: **7/7 packages successful (`@skillhill/api`, `@skillhill/contracts`, `@skillhill/ui`, `@skillhill/judge-worker`, `@skillhill/web`, `@skillhill/config`, root)**.

3. **Production Turborepo Builds**:
   ```bash
   npx turbo run build
   ```
   *Result*: **5/5 build tasks successful**, including Next.js 16.4.2 Turbopack static optimization of all web pages.

4. **Environment Security**:
   - `PAYMENT_ENABLED=false` maintained.
   - No production secrets added to source control.
   - Legacy `Skill-Hill-main` repository remains untouched.
