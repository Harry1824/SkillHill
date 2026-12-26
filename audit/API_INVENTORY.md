# SkillHill — API Endpoint Inventory & Contracts

This document catalogs all REST and WebSocket endpoints exposed by the backend API (`apps/api`), including path parameters, authentication requirements, request schemas, and response formats.

---

## 1. System & Health

| Method | Endpoint | Auth | Purpose & Contracts |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | System liveness probe and MongoDB connection status. Returns `{ status: "ok", database: "connected" }`. |
| `GET` | `/docs` | Public | Swagger UI interactive API documentation. |
| `GET` | `/api-docs.json` | Public | OpenAPI 3.0 specification JSON. |

---

## 2. Authentication & Account Management (`/auth`)

| Method | Endpoint | Auth | Request Body / Params | Response Contract |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public (Turnstile) | `{ firstName, lastName, email, password, turnstileToken }` | `201 Created`: `{ user, expiresIn }` + sets cookies |
| `POST` | `/auth/login` | Public (Turnstile) | `{ email, password, turnstileToken }` | `200 OK`: `{ user, expiresIn }` + sets cookies |
| `POST` | `/auth/refresh` | Cookie / Body | Optional `{ refreshToken }` | `200 OK`: `{ user, expiresIn }` + rotates cookies |
| `POST` | `/auth/logout` | Authenticated | Optional `{ refreshToken }` | `200 OK`: `{ message }` + clears auth cookies |
| `GET` | `/auth/me` | Authenticated | None | `200 OK`: `User` profile object (passwords/tokens omitted) |
| `PUT` | `/auth/me` | Authenticated | `multipart/form-data`: `firstName`, `lastName`, optional file `avatar` | `200 OK`: Updated `User` object |
| `GET` | `/auth/check` | Authenticated | None | `200 OK`: `{ userId, email, role, accountStatus, isEmailVerified }` |
| `POST` | `/auth/forgot-password` | Public (Turnstile) | `{ email, turnstileToken }` | `200 OK`: Generic success string (anti-enumeration) |
| `POST` | `/auth/reset-password` | Public | `{ email, token, password }` | `200 OK`: Success notice; invalidates existing sessions |
| `DELETE`| `/auth/me` | Authenticated | None | `200 OK`: Soft-deletes user account (`deletedAt: now`) |

### OAuth & Verification Endpoints
- `GET /auth/google`: Initiates Google OAuth redirect with CSRF state stored in Redis.
- `GET /auth/google/callback`: Handles Google code exchange, user creation/linking, redirects to frontend with cookies.
- `GET /auth/github`: Initiates GitHub OAuth redirect.
- `GET /auth/github/callback`: Handles GitHub code exchange and session issuance.
- `POST /auth/otp/send`: Authenticated; sends 6-digit email OTP via Nodemailer SMTP.
- `POST /auth/otp/verify`: Authenticated; accepts `{ otp: "123456" }`; marks `isEmailVerified: true`.

### KYC Endpoints
- `PUT /auth/kyc`: Authenticated; updates `{ panNumber, bankAccountNumber, ifscCode, upiId }`. Encrypts via AES-256-GCM.
- `GET /auth/kyc/status`: Authenticated; returns verification booleans `{ panVerified, kycStatus, hasPan, hasUpiId }`.
- `GET /auth/kyc/details`: Authenticated; returns decrypted plain-text KYC values. ⚠️ *Direct audit finding*.

---

## 3. Contests & Leaderboards (`/contests`)

| Method | Endpoint | Auth | Request / Query | Response Contract |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/contests` | Public | `?status=active\|upcoming\|settled&search=q&page=1&limit=12` | `{ contests: [{ contest, participantCount }], total, totalPages }` |
| `GET` | `/contests/:id` | Public | Path: `:id` (24-char ObjectId) | Full `Contest` document with public problem metadata |
| `POST` | `/contests/:id/join` | Authenticated | `{ turnstileToken }` | `201 Created`: `Participation` record. Deducts fee from wallet if paid. |
| `POST` | `/contests/:id/start`| Authenticated | Path: `:id` | Transitions user status from `registered` → `started` |
| `GET` | `/contests/:id/participate` | Authenticated | Path: `:id` | Returns user's own `Participation` doc (or null) |
| `GET` | `/contests/:id/leaderboard` | Public | `?limit=50` | `{ contestId, entries: [{ rank, user, totalScore, submittedAt }] }` |
| `GET` | `/contests/:id/leaderboard/me` | Authenticated | Path: `:id` | Current user's rank, score, and participation status |

---

## 4. Problems & Submissions (`/contests` & `/problems`)

| Method | Endpoint | Auth | Details |
| :--- | :--- | :--- | :--- |
| `GET` | `/problems` | Public | Paginated practice problem search (`difficulty`, `type`, `language`, `search`). |
| `GET` | `/problems/:slug` | Public | Detail of problem for practice mode; excludes hidden test cases and answer keys. |
| `GET` | `/contests/:id/problems` | Authenticated / Public | Returns problems for a contest. Hidden test cases stripped. |
| `POST` | `/contests/:id/submissions` | Authenticated | Body: `{ problemId, language, code, mode: "run"\|"submit" }`. Submits to judge queue. |
| `GET` | `/contests/:id/submissions` | Authenticated | Returns current user's submission history for this contest. |
| `GET` | `/contests/:id/submissions/:id` | Authenticated | Retrieves submission status, compiler output, and public test verdicts. |

---

## 5. Wallet, Payments & Webhooks (`/wallet`, `/payments`, `/webhooks`)

| Method | Endpoint | Auth | Status & Details |
| :--- | :--- | :--- | :--- |
| `GET` | `/wallet/balance` | Authenticated | Returns `{ balance, locked, available, totalDeposited, totalWon, ... }`. |
| `GET` | `/wallet/transactions` | Authenticated | Paginated transaction history filtered by `type`. |
| `POST` | `/wallet/deposit` | Authenticated | Body: `{ amount }`. Disabled by config (`403 PAYMENTS_DISABLED`). |
| `POST` | `/wallet/withdraw` | Authenticated (Turnstile) | Body: `{ amount, upiId, turnstileToken }`. Dispatches to RazorpayX. |
| `GET` | `/payments` | Authenticated | User's Razorpay payment order history. |
| `POST` | `/payments/create-order`| Authenticated | Body: `{ amount, purpose, contestId }`. Disabled by config. |
| `POST` | `/webhooks/razorpay` | Public (HMAC Verified) | Webhook receiver. Validates HMAC signature over `req.rawBody`. Idempotently credits wallet. |

---

## 6. Administrative Endpoints (`/admin`)

| Method | Endpoint | Role | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/admin/auth/login` | Staff | Admin login. Returns user + tokens in JSON body. |
| `GET` | `/admin/stats` | Staff | Operational stats: user count, contest count, total fees earned. |
| `GET` | `/admin/accounts` | Admin | Filterable, paginated user list. |
| `PUT` | `/admin/accounts/:id/status` | Admin | Modifies account status (`active`, `flagged`, `banned`). Logs audit entry. |
| `PUT` | `/admin/accounts/:id/role` | Admin | Modifies user role (`user`, `creator`, `admin`). Logs audit entry. |
| `GET` | `/admin/kyc/pending` | Admin | List pending KYC submissions. |
| `GET` | `/admin/kyc/:userId` | Admin | Inspect decrypted KYC details for a user. |
| `POST` | `/admin/kyc/:userId/verify` | Admin | Marks KYC verified. Logs audit entry. |
| `POST` | `/admin/kyc/:userId/reject` | Admin | Rejects KYC with reason. Logs audit entry. |
| `POST` | `/contests` | Staff | Creates new draft contest. |
| `PUT` | `/contests/:id` | Staff | Updates draft contest. |
| `POST` | `/contests/:id/publish` | Staff | Publishes contest (draft → active) and schedules freeze job. |
| `POST` | `/contests/:id/freeze` | Staff | Manually freezes active contest. |
| `POST` | `/contests/:id/settle` | Staff | Manually settles frozen contest & triggers prize distribution. |
| `POST` | `/contests/:id/cancel` | Staff | Cancels contest and refunds participant entry fees. |
| `POST` | `/contests/:id/problems` | Staff | Adds coding or MCQ problem to draft contest. |
| `PUT` | `/contests/:id/problems/:id` | Staff | Updates draft problem. |
| `DELETE`| `/contests/:id/problems/:id` | Staff | Removes problem from draft contest. |
| `GET` | `/admin/payments` | Admin | Search all payment records. |
| `POST` | `/admin/payments/:id/refund` | Admin | Dispatches Razorpay refund and reverses wallet deposit. |
| `GET` | `/admin/audit` | Admin | Query system audit logs with actor/action/resource filters. |
