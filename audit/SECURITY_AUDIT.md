# SkillHill — Comprehensive Defensive Security Audit

This defensive code review evaluates authentication, authorization, session handling, cryptography, input validation, code execution isolation, and financial integrity across the codebase.

---

## 1. Summary of Prioritized Findings

| ID | Title | Severity | Status | Affected Component |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | Session Cookie Namespace Collision between Web & Admin | **Critical** | Confirmed | `apps/gateway/server.js`, `apps/api/src/utils/cookies.ts` |
| **SEC-02** | Rate Limiter Fail-Closed Denial of Service when Redis Fails | **High** | Confirmed | `apps/api/src/middlewares/rate-limiter.ts` |
| **SEC-03** | Raw JWT Token Exposure in Admin Login JSON Body | **High** | Confirmed | `apps/api/src/modules/auth/routes/auth-admin-auth.routes.ts` |
| **SEC-04** | Insecure OAuth Account Linking (Pre-Account Takeover) | **High** | Confirmed | `apps/api/src/modules/auth/services/auth-google.service.ts` |
| **SEC-05** | Plain-Text Decrypted KYC Data Exposure via REST Endpoint | **High** | Confirmed | `apps/api/src/modules/auth/routes/auth-kyc.routes.ts` |
| **SEC-06** | TOCTOU Race Condition in Contest Maximum Participant Cap | **Medium** | Confirmed | `apps/api/src/modules/contest/participation.service.ts` |
| **SEC-07** | Static Hardcoded Salt in Key Derivation for AES Encryption | **Medium** | Confirmed | `apps/api/src/utils/encryption.ts` |
| **SEC-08** | Missing Audit Logging on Problem and Language Mutations | **Medium** | Confirmed | `problem.routes.ts`, `language.routes.ts` |
| **SEC-09** | Non-Atomic Rate Limiter Window Key Expiry | **Medium** | Confirmed | `apps/api/src/middlewares/rate-limiter.ts` |
| **SEC-10** | Missing `PAYMENT_ENABLED` Guard on `/wallet/withdraw` | **Low** | Confirmed | `apps/api/src/modules/wallet/wallet.routes.ts` |
| **SEC-11** | Shared Docker Engine Socket in Public Request Process | **Low** | Confirmed | `apps/api/src/modules/judge/docker/sandbox.ts` |

---

## 2. Detailed Vulnerability Analyses

### Finding SEC-01: Session Cookie Namespace Collision between Web & Admin
- **Severity**: **Critical**
- **Status**: Confirmed
- **Location**: `apps/gateway/server.js` (Lines 6–63) and `apps/api/src/utils/cookies.ts` (Lines 6–32)
- **Evidence**:
  The unified reverse proxy mounts both `apps/web` (port 3002) and `apps/admin` (port 3001) under a single origin (`http://localhost:3000`). Both applications consume and issue cookies named `accessToken` and `refreshToken` with `Path=/`.
- **Impact**:
  When an administrator logs into `http://localhost:3000/admin`, their browser cookie is overwritten with the staff JWT. If they then navigate to `http://localhost:3000/`, the player site treats them as an administrator. Conversely, logging in as an ordinary player on `/login` overwrites the cookie with a regular user token, causing the admin dashboard to immediately throw "Not staff" and log the user out. There is zero cryptographic or namespace session boundary between the two apps.
- **Recommended Mitigation**:
  1. In the target rebuild, separate cookie names completely: `sh_user_session` for players and `sh_admin_session` for administrative routes.
  2. Scope admin cookies to `Path=/admin` or run the admin panel on a distinct subdomain (`admin.skillhill.dev`).
- **Regression Test**:
  Simulate login to `/auth/login` as User A, verify cookie `sh_user_session` is set; simulate login to `/admin/auth/login` as Admin B, verify `sh_admin_session` is set without mutating `sh_user_session`.

---

### Finding SEC-02: Rate Limiter Fail-Closed Denial of Service
- **Severity**: **High**
- **Status**: Confirmed
- **Location**: `apps/api/src/middlewares/rate-limiter.ts` (Lines 48–73)
- **Evidence**:
  ```typescript
  try {
    const key = keyResolver ? keyResolver(req) : req.ip ?? "unknown"
    await limiter.consume(key)
    next()
  } catch (rejRes) {
    const rej = rejRes as { msBeforeNext?: number }
    const retryAfter = rej.msBeforeNext ? Math.ceil(rej.msBeforeNext / 1000) : 60
    res.status(429).json({ success: false, error: errorMessage, retryAfterSeconds: retryAfter })
  }
  ```
- **Impact**:
  `limiter.consume(key)` performs `await redis.incr(fullKey)`. If Upstash Redis is temporarily unreachable, misconfigured, or has exhausted its daily quota, the call rejects with a network error. The `catch` block catches all errors indiscriminately and returns HTTP 429 Too Many Requests. This causes an immediate, total platform outage on all critical paths (login, signup, password reset, contest submissions, withdrawals).
- **Recommended Mitigation**:
  Differentiate between a rate-limit rejection (`rej.msBeforeNext !== undefined`) and an infrastructure network error (`err instanceof Error`). On Redis infrastructure errors, log a critical warning and fail open (allow the request through) or fallback to an in-memory sliding window counter.
- **Regression Test**:
  Mock `redis.incr` to reject with `new Error("Connection refused")`. Execute request through `loginLimiter`. Expect request to proceed to route handler with logged warning, not return 429.

---

### Finding SEC-03: Raw JWT Token Exposure in Admin Login JSON Body
- **Severity**: **High**
- **Status**: Confirmed
- **Location**: `apps/api/src/modules/auth/routes/auth-admin-auth.routes.ts` (Lines 71–74)
- **Evidence**:
  ```typescript
  const { user, tokens } = await adminLoginUser(req.body)
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken)
  sendSuccess(res, { user, tokens }, "Admin login successful")
  ```
  In contrast, the user login route (`auth.routes.ts` line 171) strictly returns `sendSuccess(res, { user, expiresIn: tokens.expiresIn })`.
- **Impact**:
  Transmitting raw JWTs in JSON response bodies exposes administrative tokens to client-side XSS extraction, browser extension scraping, and network inspection logs. This directly breaches the session contract defined in `apps/api/AGENTS.md` ("Never include raw tokens in JSON response bodies").
- **Recommended Mitigation**:
  Update line 73 of `auth-admin-auth.routes.ts` to `sendSuccess(res, { user, expiresIn: tokens.expiresIn }, "Admin login successful")`.
- **Regression Test**:
  Perform `POST /admin/auth/login`. Assert `response.body.data.tokens` is undefined and `response.headers["set-cookie"]` contains `accessToken`.

---

### Finding SEC-04: Insecure OAuth Account Linking (Pre-Account Takeover)
- **Severity**: **High**
- **Status**: Confirmed
- **Location**: `apps/api/src/modules/auth/services/auth-google.service.ts` (Lines 162–189) and `auth-github.service.ts` (Lines 157–180)
- **Evidence**:
  ```typescript
  let user = await User.findOne({
    $or: [{ googleId: googleUser.sub }, { email: googleUser.email }],
  }).select("+refreshTokens")
  if (user) {
    if (!user.googleId) {
      user.googleId = googleUser.sub
      user.authProvider = "email" // Keeps existing provider and password
    }
    user.isEmailVerified = user.isEmailVerified || googleUser.email_verified
    await user.save({ validateBeforeSave: false })
  }
  ```
- **Impact**:
  An attacker can register an unverified account using `victim@gmail.com` and an arbitrary password. When the legitimate victim later signs in using Google OAuth, the system matches the email and links the account without requiring password confirmation or invalidating the old password. The attacker can then log in using email/password and access the victim's account and wallet.
- **Recommended Mitigation**:
  If an existing account has `isEmailVerified: false`, reject automatic linking and require email verification of the existing password or force a password reset before linking the OAuth provider.
- **Regression Test**:
  Create user with `isEmailVerified: false` and password `attackerPass`. Execute `handleGoogleCallback` for the same email. Ensure either link is rejected or password is neutralized.

---

### Finding SEC-05: Plain-Text Decrypted KYC Data Exposure via REST Endpoint
- **Severity**: **High**
- **Status**: Confirmed
- **Location**: `apps/api/src/modules/auth/routes/auth-kyc.routes.ts` (Lines 169–180)
- **Evidence**:
  ```typescript
  kycRouter.get("/details", authenticate, async (req: Request, res: Response, next: NextFunction) => {
    const details = await getKycDetails(req.user!.userId)
    sendSuccess(res, details)
  })
  ```
- **Impact**:
  `getKycDetails` decrypts `panNumberEncrypted`, `bankAccountNumberEncrypted`, `ifscCodeEncrypted`, and `upiIdEncrypted` and sends raw financial PII over HTTP JSON. While intended for self-inspection, this violates `AI_rules.md` line 44 ("KYC fields are encrypted at rest... Never returned in any API response"). Any XSS or session compromise immediately exposes sensitive Indian tax and banking identifiers.
- **Recommended Mitigation**:
  Deprecate `GET /auth/kyc/details`. The profile UI should only consume `GET /auth/kyc/status`, which returns masked values (e.g. `panLast4: "1234"`, `hasBankAccount: true`).
- **Regression Test**:
  Invoke `GET /auth/kyc/details`. Ensure full PAN and account numbers are replaced with masked strings (`******1234`).

---

### Finding SEC-06: TOCTOU Race Condition in Contest Participant Cap
- **Severity**: **Medium**
- **Status**: Confirmed
- **Location**: `apps/api/src/modules/contest/participation.service.ts` (Lines 70–83)
- **Evidence**:
  ```typescript
  if (contest.maxParticipants) {
    const participantCount = await Participation.countDocuments({ contestId })
    if (participantCount >= contest.maxParticipants) {
      throw Object.assign(new Error("This contest is full"), { status: 400, code: "CONTEST_FULL" })
    }
  }
  ...
  participation = await Participation.create({ userId, contestId, status: "registered" })
  ```
- **Impact**:
  Under high concurrency when a popular ₹20 contest opens with a strict seat limit (e.g. 100 spots), multiple concurrent join requests can read `participantCount = 99` simultaneously and all proceed to deduct fees and insert participation rows, causing the contest to exceed its declared capacity.
- **Recommended Mitigation**:
  Use an atomic conditional decrement on the `Contest` document (e.g. `Contest.findOneAndUpdate({ _id: contestId, currentParticipants: { $lt: maxParticipants } }, { $inc: { currentParticipants: 1 } })`) or a Redis distributed lock during join.
- **Regression Test**:
  Simulate 10 concurrent join requests on a contest with `maxParticipants = 1`. Assert that exactly 1 request succeeds and 9 receive `CONTEST_FULL`.

---

### Finding SEC-07: Static Hardcoded Salt in Cryptographic Key Derivation
- **Severity**: **Medium**
- **Status**: Confirmed
- **Location**: `apps/api/src/utils/encryption.ts` (Line 11)
- **Evidence**:
  ```typescript
  function getEncryptionKey(): Buffer {
    const key = process.env.ENCRYPTION_KEY
    if (!key) throw new Error("ENCRYPTION_KEY environment variable is required")
    return scryptSync(key, "skillshill-kyc-salt", 32)
  }
  ```
- **Impact**:
  `scryptSync` derives the AES-256 key using a hardcoded static salt (`"skillshill-kyc-salt"`). If two environments (e.g. staging and production) happen to share a common passphrase, rainbow tables or precomputed tables can be reused. Additionally, `const KEY = getEncryptionKey()` executes at module import time, risking premature execution before environment variables are loaded.
- **Recommended Mitigation**:
  Require `ENCRYPTION_KEY` to be a pre-generated, cryptographically secure 32-byte hex string (64 characters) directly passed to `createCipheriv`, avoiding runtime key derivation with hardcoded salts.

---

### Finding SEC-08: Missing Audit Trail on Problem & Language Modifications
- **Severity**: **Medium**
- **Status**: Confirmed
- **Location**: `apps/api/src/modules/problem/problem.routes.ts` and `apps/api/src/modules/language/language.routes.ts`
- **Evidence**:
  While wallet transactions, contest state transitions, user status modifications, and KYC reviews call `auditService.log()`, routes for creating, updating, or deleting contest problems, test cases, and judge execution commands (`compileCommand`, `runCommand`, `dockerImage`) contain zero calls to `auditService.log()`.
- **Impact**:
  A rogue staff member or compromised administrator account could alter language container commands or tamper with test cases without leaving an entry in `audit_logs`.
- **Recommended Mitigation**:
  Wrap all mutating handlers in `problem.routes.ts` and `language.routes.ts` with `auditService.log()`.

---

### Finding SEC-09: Non-Atomic Rate Limiting Window Expiry
- **Severity**: **Medium**
- **Status**: Confirmed
- **Location**: `apps/api/src/middlewares/rate-limiter.ts` (Lines 25–28)
- **Evidence**:
  ```typescript
  const count = await redis.incr(fullKey)
  if (count === 1) {
    await redis.expire(fullKey, this.duration)
  }
  ```
- **Impact**:
  If the application restarts or a network timeout occurs between `redis.incr` and `redis.expire`, the key will never expire, permanently blocking the user or IP from performing that action until manual Redis intervention.
- **Recommended Mitigation**:
  Use Upstash Redis atomic Lua evaluation (`redis.eval`) or use `redis.set(fullKey, 1, { nx: true, ex: duration })` with `redis.incr` conditional fallback.

---

### Finding SEC-10: Missing `PAYMENT_ENABLED` Gate on Withdrawal Requests
- **Severity**: **Low**
- **Status**: Confirmed
- **Location**: `apps/api/src/modules/wallet/wallet.routes.ts` (Lines 187–205)
- **Evidence**:
  While `POST /payments/create-order` and `POST /wallet/deposit` strictly check `if (!config.PAYMENT_ENABLED) throw 403 PAYMENTS_DISABLED`, `POST /wallet/withdraw` only checks `if (!config.RAZORPAY_KEY_ID || !config.RAZORPAYX_ACCOUNT_NUMBER)`.
- **Impact**:
  If live RazorpayX credentials are added to `.env` while `PAYMENT_ENABLED=false` is maintained, withdrawals would proceed, violating the administrative payment hold policy.
- **Recommended Mitigation**:
  Add `if (!config.PAYMENT_ENABLED) return sendError(res, "Withdrawals are currently on hold...", 403, undefined, "PAYMENTS_DISABLED")` to `/wallet/withdraw`.

---

### Finding SEC-11: Docker Engine Socket Exposure to API Process
- **Severity**: **Low**
- **Status**: Confirmed
- **Location**: `apps/api/src/modules/judge/docker/sandbox.ts`
- **Evidence**:
  The Express API server directly initializes `new Docker()` and connects to the host Docker daemon pipe (`npipe:////./pipe/docker_engine`).
- **Impact**:
  If a Remote Code Execution (RCE) flaw were discovered in an Express route or dependency, an attacker who compromised the Node.js process could issue arbitrary commands to Docker on the host.
- **Recommended Mitigation**:
  Decouple the judge into an isolated worker service on an internal private subnet with no public HTTP exposure.
