# SkillHill — Production Deployment & Operations Guide

## 1. Overview & Architecture Summary

SkillHill is an enterprise-grade competitive programming and skill-gaming platform built as a clean, decoupled modular monorepo.

### Platform Components
| Service | Technology | Port | Publicly Exposed? | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **`@skillhill/web`** | Next.js 16.4.2 (App Router), React 19.3.1, Tailwind CSS | `3000` | Yes (via HTTPS Reverse Proxy) | Player & Staff unified responsive UI |
| **`@skillhill/api`** | Express 4.21, TypeScript, Pino, Mongoose | `5000` | Yes (via HTTPS Reverse Proxy) | REST API, Auth, Problem Catalog, Submissions |
| **`@skillhill/judge-worker`** | Isolated Node.js daemon with native process sandboxes | None | **No** (Internal Only) | Decoupled background code judging engine |
| **MongoDB** | MongoDB 7.0+ (Single or Multi-Node Replica Set `rs0`) | `27017` | **No** (Internal Only) | Authoritative ACID persistence |
| **Redis** | Redis 7.0+ Alpine (`appendonly yes`) | `6379` | **No** (Internal Only) | Job queue, distributed rate limiter, revocation cache |

---

## 2. System Prerequisites & Runtime Requirements

### Minimum Hardware
- **CPU:** 4 vCPU cores minimum (2 for web/API, 2 for judge worker execution sandboxes).
- **RAM:** 8 GB minimum (16 GB recommended for high concurrent submission load).
- **Disk:** 50 GB SSD with fast I/O for temporary compile/execution sandboxes.

### Software Dependencies
| Runtime / Tool | Minimum Version | Verified Production Version |
| :--- | :--- | :--- |
| **Node.js** | `>= 20.18.0 LTS` | `v20.18.0` / `v24.14.0` |
| **npm** | `>= 10.0.0` | `11.9.0` |
| **Docker & Docker Compose** | `>= 24.0.0` | `27.x` |
| **Python** | `>= 3.10` | `Python 3.14.2` |
| **Java JDK** | `>= 17` | `OpenJDK 21` / `Java 25.0.1` |
| **C++ Toolchain** | `g++ >= 11` | `GCC/G++ 12+` (Packaged inside `Dockerfile.worker`) |

> [!IMPORTANT]
> **Host vs Containerized Runtimes:**
> In local development on Windows without `g++` in PATH, C++ submissions are automatically detected as unavailable and rejected with a clean `400 Bad Request` to preserve integrity. In production containerized deployments (`Dockerfile.worker`), `g++` is packaged directly into the Debian image, providing full support for C++20.

---

## 3. Environment Configuration Contract

Production configurations are loaded via environment variables. Startup strictly validates all variables using Zod (`apps/api/src/config/env.ts`). **Production startup will immediately abort if dev placeholder secrets or insecure settings are detected.**

### Required Environment Variables
| Variable | Required in Prod | Example / Guidance |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes | Must be `production`. |
| `PORT` | Yes | `5000` (API internal listening port). |
| `API_BASE_URL` | Yes | `https://api.skillhill.dev` (Public API URL). |
| `NEXT_PUBLIC_APP_URL` | Yes | `https://skillhill.dev` (Public Web URL). |
| `NEXT_PUBLIC_API_URL` | Yes | `https://api.skillhill.dev`. |
| `CORS_ORIGINS` | Yes | `https://skillhill.dev` (Comma-separated trusted origins). |
| `JWT_ACCESS_SECRET` | **CRITICAL** | Minimum 32-character random string (`openssl rand -base64 32`). |
| `JWT_REFRESH_SECRET` | **CRITICAL** | Different 32-character random string (`openssl rand -base64 32`). Must not match access secret. |
| `ENCRYPTION_KEY` | **CRITICAL** | Exactly 64 hex characters (32 bytes) (`openssl rand -hex 32`). Used for AES-256-GCM KYC encryption. |
| `COOKIE_DOMAIN` | Optional | Leave empty/blank for Host-Only cookies (mandatory when using Vercel same-origin `/api` proxy). Set only if using custom shared domain like `.yourdomain.com`. |
| `COOKIE_SECURE` | Yes | Must be `true` in production behind HTTPS reverse proxy / Vercel. |
| `USER_COOKIE_NAME` | Yes | `sh_user_session` (Protects against session collisions). |
| `USER_REFRESH_COOKIE_NAME`| Yes | `sh_user_refresh`. |
| `ADMIN_COOKIE_NAME` | Yes | `sh_admin_session` (Completely isolated admin context). |
| `ADMIN_REFRESH_COOKIE_NAME`| Yes | `sh_admin_refresh`. |
| `MONGODB_URI` | Yes | `mongodb+srv://...` (Atlas) or `mongodb://mongo:27017/skillhill?replicaSet=rs0`. |
| `REDIS_URL` | Yes | `rediss://...` (Upstash TLS) or `redis://redis:6379`. |
| `PAYMENT_ENABLED` | **CRITICAL** | Must remain `false`. Startup will fail if set to `true`. |
| `EMAIL_DELIVERY_ENABLED` | Yes | Set to `false` until real SMTP provider credentials are provided. |
| `CODE_EXECUTION_ENABLED` | Yes | Set to `false` on web/API servers when background judge worker is not deployed. |
| `JUDGE_ISOLATION_REQUIRED`| Optional | Enforces bubblewrap (`bwrap`) sandbox check; blocks execution if isolation runtime is absent. |
| `GOOGLE_CLIENT_ID` | Optional | `*.apps.googleusercontent.com` from Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth client secret. Stored strictly server-side. |
| `GOOGLE_REDIRECT_URI` | Optional | Defaults to `${API_BASE_URL}/api/auth/oauth/google/callback`. When using Vercel proxy, set to `${FRONTEND_URL}/api/auth/oauth/google/callback`. |
| `GITHUB_CLIENT_ID` | Optional | Client ID from GitHub Developer Settings > OAuth Apps. |
| `GITHUB_CLIENT_SECRET` | Optional | GitHub OAuth client secret. Stored strictly server-side. |
| `GITHUB_REDIRECT_URI` | Optional | Defaults to `${API_BASE_URL}/api/auth/oauth/github/callback`. When using Vercel proxy, set to `${FRONTEND_URL}/api/auth/oauth/github/callback`. |
| `CLOUDINARY_CLOUD_NAME`| Optional | Cloudinary cloud name for persistent avatar storage. In production, custom uploads require Cloudinary. |
| `CLOUDINARY_API_KEY` | Optional | Cloudinary API key (server-side only). |
| `CLOUDINARY_API_SECRET` | Optional | Cloudinary API secret (server-side only; never leaked to browser). |
| `AVATAR_UPLOAD_DIR` | Optional | Local disk upload directory (defaults to `uploads/avatars`). |
| `FRONTEND_URL` | Optional | Public frontend URL (e.g. `https://skillhill.vercel.app` or first origin in `CORS_ORIGINS`). |

### 3.1 OAuth Provider Configuration Checklist

#### Google OAuth 2.0
1. Create a project in Google Cloud Console.
2. Configure OAuth Consent Screen (scopes: `openid`, `email`, `profile`).
3. Under **Credentials > Create Credentials > OAuth client ID (Web application)**:
   - **Authorized JavaScript origins:**
     - Local dev: `http://localhost:3000`, `http://localhost:5000`
     - Production: `https://skillhill.dev`, `https://api.skillhill.dev`
   - **Authorized redirect URIs:**
     - Local dev: `http://localhost:5000/api/auth/oauth/google/callback`
     - Production: `https://api.skillhill.dev/api/auth/oauth/google/callback`

#### GitHub OAuth 2.0
1. Go to GitHub > **Settings > Developer Settings > OAuth Apps > New OAuth App**.
2. Fill in:
   - **Application name:** `SkillHill` (or `SkillHill Local`)
   - **Homepage URL:**
     - Local dev: `http://localhost:3000`
     - Production: `https://skillhill.dev`
   - **Authorization callback URL:**
     - Local dev: `http://localhost:5000/api/auth/oauth/github/callback`
     - Production: `https://api.skillhill.dev/api/auth/oauth/github/callback`
3. Generate Client Secret and configure `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

### 3.2 Profile Avatar Storage Configuration

SkillHill supports two storage adapters for custom profile pictures:
1. **Cloudinary CDN (Recommended for Production):**
   - Automatically active when `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are provided.
   - Uploads are sent server-to-server with cryptographic HMAC-SHA1 signatures; API secrets are never exposed to the client.
   - Old custom avatars are automatically destroyed via Cloudinary Admin API when replaced or deleted.
2. **Local Static Storage (Development / Self-Hosted Fallback):**
   - Active when Cloudinary credentials are not set.
   - Saves normalized 400x400 WebP images to `uploads/avatars/`.
   - Served by the API static middleware at `/uploads/avatars/<filename>`.
   - In containerized deployments using local disk storage, mount a persistent Docker volume to `/app/uploads/avatars`.

---

## 4. Database Setup & Index Initialization

### 4.1 Replica Set Requirement (Mandatory for ACID Transactions)
SkillHill requires a MongoDB replica set (`rs0`) even on single-node instances. This allows MongoDB to execute multi-document ACID transactions for atomic wallet operations, contest prize distributions, and rating calculations.

**Docker Compose Auto-Initialization:**
Our `docker-compose.yml` automatically starts `mongod` with `--replSet rs0` and initializes the replica set on container boot.

**Manual Replica Set Initiation (Standalone MongoDB):**
```bash
mongosh --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "localhost:27017" }] })'
```

### 4.2 Explicit Index Initialization
To ensure consistent query performance, partial unique constraints, and TTL expirations without relying on automatic index builds in production, run:
```bash
npm run db:index --workspace=@skillhill/api
```
This script creates all necessary indexes:
- `User`: `email` (unique), `username` (unique), `role`
- `SessionFamily`: `familyId` (unique), `userId`, `expiresAt` (TTL)
- `RefreshToken`: `jti` (unique), `familyId`, `expiresAt` (TTL)
- `Problem`: `slug` (unique), `difficulty`, `isPublished`
- `Contest`: `slug` (unique), `status`, `startTime`, `endTime`
- `Submission`: `problemId`, `userId`, `verdict`, `createdAt`
- `AdminAuditLog`: `adminId`, `action`, `createdAt`

---

## 5. First-Time Secure Administrator Provisioning

Production installations do not come with any default credentials. Seed scripts strictly skip user and administrator creation when `NODE_ENV === "production"`.

To provision the initial administrator account securely, use the server-side provisioning CLI:

```bash
# Option A: Interactive / Auto-generated Cryptographic Password
npm run admin:provision --workspace=@skillhill/api -- --email="ops@yourdomain.com" --username="lead_admin"

# Option B: Explicit Strong Password
npm run admin:provision --workspace=@skillhill/api -- --email="ops@yourdomain.com" --username="lead_admin" --password="SuperSecurePassword123!@#"

# To reset an existing administrator's password:
npm run admin:provision --workspace=@skillhill/api -- --email="ops@yourdomain.com" --password="NewSecurePassword123!@#" --reset
```

> [!NOTE]
> Passwords must be at least 12 characters long and contain uppercase, lowercase, numbers, and special symbols. Plaintext passwords are never logged or stored; they are hashed with bcrypt (salt rounds = 12).

---

## 6. Docker Container Deployment

### 6.1 Build and Run via Docker Compose
```bash
# 1. Create .env.production from template
cp .env.production.example .env.production

# 2. Build production images
docker compose build

# 3. Start services in background
docker compose up -d

# 4. Initialize database indexes
docker compose exec api npm run db:index

# 5. Provision the initial administrator
docker compose exec api npm run admin:provision -- --email="admin@yourdomain.com" --username="lead_admin"
```

### 6.2 Health & Readiness Verification
- **Liveness Probe:** `http://localhost:5000/health/live` (Returns `200 OK` if Express process is active).
- **Readiness Probe:** `http://localhost:5000/health/ready` (Returns `200 OK` when MongoDB is connected; returns `503 Service Unavailable` if database is down).
- **Diagnostic Health:** `http://localhost:5000/health` (Returns detailed memory, uptime, database, and Redis status).

---

## 7. Reverse Proxy & SSL Configuration (Caddy / Nginx)

Expose only the `web` (`:3000`) and `api` (`:5000`) services through an SSL-terminating reverse proxy.

### Sample Caddyfile
```caddy
skillhill.dev {
    reverse_proxy localhost:3000
    encode gzip zstd
}

api.skillhill.dev {
    reverse_proxy localhost:5000
    encode gzip zstd
}
```

---

## 8. Backup & Disaster Recovery

### MongoDB Database Backup
```bash
# Perform compressed BSON dump
docker compose exec mongo mongodump --db skillhill --archive=/data/db/backup_$(date +%F).gz --gzip
```

### MongoDB Database Restore
```bash
# Restore from backup archive
docker compose exec mongo mongorestore --nsInclude="skillhill.*" --archive=/data/db/backup_2026-10-19.gz --gzip --drop
```

### Redis Snapshot
Redis is configured with Append-Only File (`AOF`) and hourly RDB snapshots persisted to the named volume `redis-data`.

---

## 9. Dependency Security Audit & Mitigations

Current workspace `npm audit` shows 10 advisories restricted entirely to development and build-time tooling:
- **`vitest` / `tinypool` / `@vitest/mocker` (Critical / Moderate):**
  - Affected scope: Unit and integration test runner (`npm test`).
  - Runtime impact: **None**. Excluded from production Docker images (`NODE_ENV=production`).
  - Mitigation: Pinned test-suite execution to trusted repository tests only. Major breaking upgrade to `vitest@5` scheduled for next quarter maintenance release.
- **`tailwindcss` / `chokidar` / `braces` (High / Moderate):**
  - Affected scope: Static CSS generation during `next build`.
  - Runtime impact: **None**. The Next.js runner image serves precompiled static CSS bundles.
  - Mitigation: Added non-breaking package overrides (`braces@3.0.3`, `micromatch@4.0.8`) in root `package.json`. Major migration to `tailwindcss@4` queued post-release.

---

## 10. Google OAuth 2.0 Configuration & Production Setup Guide

SkillHill implements standard Google OAuth 2.0 with PKCE (Proof Key for Code Exchange), timing-safe CSRF state validation, and atomic single-use state consumption via Redis.

### 10.1 Step-by-Step Google Cloud Console Setup

1. **Create or Select a Google Cloud Project:**
   - Navigate to [Google Cloud Console](https://console.cloud.google.com/).
   - Select or create a new project (e.g., `skillhill-production` or `skillhill-dev`).

2. **Configure the OAuth Consent Screen:**
   - Under **APIs & Services** > **OAuth consent screen**:
     - **User Type:** Choose `External`.
     - **App Name:** `SkillHill`
     - **User Support Email:** Your support or admin email.
     - **Developer Contact Email:** Your technical operations email.
   - **Scopes to Request:**
     - `openid`
     - `.../auth/userinfo.email`
     - `.../auth/userinfo.profile`
   - *Test Users (if publishing status is "Testing"):* Add authorized tester Gmail accounts.

3. **Create OAuth 2.0 Client Credentials:**
   - Navigate to **APIs & Services** > **Credentials**.
   - Click **Create Credentials** > **OAuth client ID**.
   - **Application type:** `Web application`
   - **Name:** `SkillHill Web & API Client`
   - **Authorized JavaScript origins:**
     - Local Development:
       - `http://localhost:3000`
       - `http://localhost:5000`
     - Staging / Production:
       - `https://skillhill.dev`
       - `https://api.skillhill.dev`
   - **Authorized redirect URIs (Exact matching required):**
     - Local Development:
       - `http://localhost:5000/api/auth/oauth/google/callback`
     - Staging / Production:
       - `https://api.skillhill.dev/api/auth/oauth/google/callback`
   - Click **Create**. Copy the generated **Client ID** and **Client Secret**.

### 10.2 Server-Side Environment Setup

Add credentials to `apps/api/.env` (local) or container environment (production):

```bash
GOOGLE_CLIENT_ID="<your-client-id>.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="<your-client-secret>"
GOOGLE_REDIRECT_URI="https://api.skillhill.dev/api/auth/oauth/google/callback"
```

> [!WARNING]
> **Secret Boundary Rule:**
> Never add `GOOGLE_CLIENT_SECRET` to the frontend (`apps/web/.env.local`). Secrets must remain strictly server-side within `apps/api`. The Next.js frontend only needs `NEXT_PUBLIC_API_URL` to link to `/api/auth/oauth/google`.

### 10.3 Security & Account Linking Defenses

1. **CSRF & Browser Binding:**
   - The state is a 64-character hex string stored in an `HttpOnly`, `SameSite=Lax` cookie (`sh_oauth_google`, maxAge: 10 minutes) restricted to path `/api/auth/oauth/google`.
   - Redis marks the state as consumed via atomic `SET oauth:consumed:<state> 1 EX 600 NX`, preventing callback replay attacks.
2. **PKCE S256:**
   - A base64url `code_verifier` is generated alongside the state and passed to Google during token exchange.
3. **Google ID Token Validation:**
   - Tokens returned from `https://oauth2.googleapis.com/token` include an `id_token`.
   - The server validates the token's signature, issuer (`accounts.google.com` or `https://accounts.google.com`), audience (`clientId`), and expiration timestamp, and cross-checks `sub` and `email` against the Google userinfo endpoint.
4. **Open-Redirect & Portal-Crossing Sanitization:**
   - The initiating request's `from` or `returnTo` parameter is validated via `sanitizePlayerDestination`.
   - Protocol-relative URLs (`//evil.com`), external URLs (`https://...`), Windows backslashes (`/\`), and paths targeting `/admin` are strictly replaced with `/dashboard`.
5. **Pre-Account Takeover Defense (SEC-04):**
   - If an existing local account has an unverified email address (`isEmailVerified: false`), Google OAuth account linking is rejected with HTTP 409 Conflict. This prevents an attacker from pre-registering a victim's email and waiting for the victim to log in via Google.
   - If the existing local account has a verified email address (`isEmailVerified: true`), the Google ID is linked safely without mutating existing credentials.
6. **Concurrent Callback Race Recovery:**
   - If concurrent callbacks arrive simultaneously for the same user, MongoDB unique constraint errors (E11000) on `email` or `googleId` trigger an atomic reload query to safely retrieve the existing user and issue player tokens.
7. **Session Cookie Isolation & Context Enforcement:**
   - Upon successful callback, isolated `sh_user_session` (path `/`, 15-min JWT) and `sh_user_refresh` (path `/api/auth`, 7-day token family) cookies are set with `context: "player"`.
   - Google authentication can never issue an admin session or grant administrative privileges.
8. **Rate Limiting on High-Risk Endpoints:**
   - `GET /api/auth/oauth/google`: 30 requests per minute
   - `POST /api/auth/login`: 10 requests per minute
   - `POST /api/auth/register`: 10 requests per minute
   - `POST /api/admin/auth/login`: 5 requests per minute
   - `POST /api/auth/forgot-password`: 5 requests per 15 minutes
   - `POST /api/auth/reset-password`: 10 requests per 15 minutes
   - `POST /api/submissions/run`: 15 requests per minute
   - `POST /api/submissions`: 10 requests per minute
   - `POST /api/typing-rewards/challenge`: 20 requests per minute
   - `POST /api/typing-rewards/verify`: 20 requests per minute
   - `POST /api/typing-rewards/redeem`: 5 requests per minute
   - `POST /api/contests/:id/virtual/start`: 10 requests per minute
   - `POST /api/admin/*` (mutations): 30 requests per minute
   - Backed by atomic Redis Lua evaluation with in-memory bounded fallback.

---

## 11. Complete Route & Trust-Boundary Inventory

The following table documents the authoritative security boundary for all API routes registered in `apps/api`:

| Method | Endpoint | Auth Required | Required Role / Ownership | Input Validation | Rate Limit | DB Writes / Side Effects | Sensitive Response Fields Filtered | Automated Test Suite |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | None | Public | Zod `RegisterRequestSchema` | 10 / min (IP) | Writes `User` record | Password hash excluded | `auth.integration.test.ts` |
| `POST` | `/api/auth/login` | None | Public | Zod `LoginRequestSchema` | 10 / min (IP) | Issues `SessionFamily`, sets cookies | Password hash excluded | `auth.integration.test.ts` |
| `POST` | `/api/auth/logout` | Optional | Context matching | Cookie presence | Standard | Revokes `SessionFamily`, clears cookies | None | `auth.service.test.ts` |
| `POST` | `/api/auth/refresh` | Cookie | Active token family | Refresh token signature | Standard | Rotates refresh token within transaction | Excludes secrets | `session.repository.test.ts` |
| `GET` | `/api/auth/me` | Required | Authenticated player | JWT Bearer or Cookie | Standard | None (Read only) | Excludes password, internal tokens | `auth.integration.test.ts` |
| `PUT` | `/api/auth/profile` | Required | Self ownership (`req.user.id`) | Zod `UpdateProfileSchema` | Standard | Updates `User` name, bio, password | Excludes password | `auth.service.test.ts` |
| `POST` | `/api/auth/forgot-password` | None | Public (anti-enumeration) | Zod `ForgotPasswordRequestSchema` | 5 / 15 min (IP) | Generates `PasswordResetToken` (SHA-256 hash) | Generic response message | `password-reset.integration.test.ts` |
| `POST` | `/api/auth/reset-password` | None | Valid token holder | Zod `ResetPasswordRequestSchema` | 10 / 15 min (IP) | Updates password, consumes token, revokes sessions | Generic response message | `password-reset.integration.test.ts` |
| `GET` | `/api/auth/oauth/google` | None | Public | Query param sanitization | 30 / min (IP) | Issues state & PKCE cookies | None | `google-oauth.integration.test.ts` |
| `GET` | `/api/auth/oauth/google/callback` | State cookie | Browser-bound OAuth flow | Google ID token verification | 30 / min (IP) | Provisions/links user, creates player session | Cookie-based session | `google-oauth.integration.test.ts` |
| `POST` | `/api/admin/auth/login` | None | Staff | Zod `LoginRequestSchema` | 5 / min (IP) | Issues `sh_admin_session` cookie | Excludes password | `admin.integration.test.ts` |
| `GET` | `/api/admin/auth/me` | Required | Admin role (`role: "admin"`) | Admin session token | Standard | None | Excludes password | `admin.integration.test.ts` |
| `POST` | `/api/admin/auth/logout` | Optional | Admin context | Cookie presence | Standard | Revokes admin session | None | `admin.integration.test.ts` |
| `GET` | `/api/problems` | Optional | Public / solved status | Query params (difficulty, sanitized search) | Standard | None | Secret test cases masked | `problems.integration.test.ts` |
| `GET` | `/api/problems/:slug` | Optional | Public | Slug lookup | Standard | None | Secret test cases masked (`isSample: true` only) | `problems.integration.test.ts` |
| `POST` | `/api/submissions/run` | Required | Authenticated player | Zod `RunSubmissionSchema` | 15 / min (IP/User) | None (Ephemeral execution) | Execution limits enforced | `submissions.integration.test.ts` |
| `POST` | `/api/submissions` | Required | Authenticated player | Zod `CreateSubmissionSchema` | 10 / min (IP/User) | Writes `Submission`, pushes to judge queue | Masked test cases | `submissions.integration.test.ts` |
| `GET` | `/api/submissions/:id` | Required | Owner or Admin check | MongoDB ObjectId check | Standard | None | Non-sample test outputs hidden for players | `submissions.integration.test.ts` |
| `GET` | `/api/submissions/user/stats` | Required | Self ownership | Authenticated token | Standard | None | Public stats only | `submissions.integration.test.ts` |
| `GET` | `/api/contests` | None | Public | Query filter | Standard | None | Problems hidden until start | `contests.integration.test.ts` |
| `GET` | `/api/contests/:id` | None | Public | Contest lookup | Standard | None | Masks unstarted problems | `contests.integration.test.ts` |
| `POST` | `/api/contests/:id/register` | Required | Authenticated player | Contest window check | 10 / min | Appends `registeredUserIds` | None | `contests.integration.test.ts` |
| `POST` | `/api/contests/:id/virtual/start`| Required | Authenticated player | Valid contest check | 10 / min | Creates `VirtualContestSession` | Session info | `virtual-contests.integration.test.ts` |
| `POST` | `/api/typing-rewards/challenge` | Required | Authenticated player | Mode and difficulty check | 20 / min | Issues signed HMAC challenge | Masked challenge | `typing-rewards.integration.test.ts` |
| `POST` | `/api/typing-rewards/verify` | Required | Authenticated player | Challenge verification & replay check | 20 / min | Increments player ledger points | Ledger balance | `typing-rewards.integration.test.ts` |
| `POST` | `/api/typing-rewards/redeem` | Required | Authenticated player | KYC check, balance check | 5 / min | Creates redemption request, reserves points | Masked banking details | `typing-rewards.integration.test.ts` |
| `GET` | `/api/admin/stats` | Required | Admin role (`role: "admin"`) | None | Standard | None | Platform telemetry | `admin.integration.test.ts` |
| `GET` | `/api/admin/problems` | Required | Admin role (`role: "admin"`) | Sanitized `escapeRegex` search | Standard | None | Full test cases visible | `admin.integration.test.ts` |
| `POST`| `/api/admin/problems` | Required | Admin role (`role: "admin"`) | Zod `CreateProblemSchema` | 30 / min | Writes `Problem` + audit log | Created problem | `admin.integration.test.ts` |
| `PUT` | `/api/admin/problems/:id` | Required | Admin role (`role: "admin"`) | Zod `UpdateProblemSchema` | 30 / min | Updates `Problem` + audit log | Updated problem | `admin.integration.test.ts` |
| `DELETE`| `/api/admin/problems/:id` | Required | Admin role (`role: "admin"`) | ObjectId check | 30 / min | Deletes `Problem` + audit log | Success status | `admin.integration.test.ts` |
| `GET` | `/api/admin/users` | Required | Admin role (`role: "admin"`) | Sanitized `escapeRegex` search | Standard | None | Password hash excluded | `admin.integration.test.ts` |
| `PATCH`| `/api/admin/users/:id/status` | Required | Admin role (`role: "admin"`) | Status enum + self-ban guard | 30 / min | Updates accountStatus + audit log | Updated user | `admin.integration.test.ts` |
| `PATCH`| `/api/admin/users/:id/role` | Required | Admin role (`role: "admin"`) | Role enum + self-demote guard | 30 / min | Updates role + audit log | Updated user | `admin.integration.test.ts` |
| `GET` | `/api/admin/audit` | Required | Admin role (`role: "admin"`) | Pagination params | Standard | None | Staff audit entries | `admin.integration.test.ts` |

---

## 12. Layered Ingress, Reverse Proxy, WAF & DDoS Mitigation

In production, SkillHill utilizes a defense-in-depth ingress design separating the frontend from the persistent backend API and judge worker:

```
[ Internet Traffic ]
        │
        ├──> (1) Cloudflare / AWS CloudFront / Vercel Edge Firewall
        │        - Global Anycast DDoS absorption (SYN flood, UDP amplification)
        │        - TLS 1.3 termination & HTTP/2 / HTTP/3 negotiation
        │        - Managed WAF rules (OWASP Core Rule Set, bot detection)
        │        - Staging recommendation: Enable WAF in log-only / monitoring mode first
        │
        ├──> (2) Next.js Frontend (@skillhill/web on Vercel or Node Cluster)
        │        - Protected by Vercel edge firewall & edge rate limiters
        │        - NOTE: Vercel protects ONLY the frontend web tier; it DOES NOT protect
        │          the separate backend API or judge worker.
        │
        └──> (3) Express API (@skillhill/api on Dedicated VM / ECS / Render / Fly.io)
                 - Reverse proxy (Nginx / Caddy / AWS ALB) with strict connection limits
                 - Exact CORS origin allowlisting (trusted origins only)
                 - Helmet security headers (CSP, HSTS, X-Frame-Options: DENY, X-Content-Type-Options)
                 - Express rate-limiters backed by atomic Redis Lua evaluation
                 - Anti-CSRF double-submit token verification for state-changing endpoints
                 - Zod request body validation & NoSQL regex sanitization
                 - Strict object-level ownership checks before DB mutations
```

### Origin Isolation Rules:
- **MongoDB:** Listening strictly on `127.0.0.1` or internal Docker/VPC network. Port `27017` is **never** exposed to the public Internet.
- **Redis:** Listening strictly on `127.0.0.1` or internal Docker/VPC network. Port `6379` is **never** exposed.
- **Judge Worker:** Runs as a background service without any open incoming listening ports. Worker pulls jobs outbound from Redis queue.

---

## 13. Password Recovery Architecture & Email Operations

### 13.1 Security Specifications
- **Anti-Account Enumeration:** `POST /api/auth/forgot-password` returns the exact same generic success message (`If an account with that email exists, password reset instructions have been sent.`) whether the email exists, does not exist, belongs to a banned account, or belongs to a Google-only account.
- **Google-Only Account Advisory:** If a user registered exclusively via Google OAuth requests a password reset, an advisory transactional email is sent explaining they sign in using Google and no local password exists.
- **Cryptographic Random Token:** 32-byte secure random token (`crypto.randomBytes(32).toString("hex")`).
- **One-Way Token Hashing:** The database stores only the SHA-256 hash of the token (`tokenHash: crypto.createHash("sha256").update(token).digest("hex")`). Plaintext reset tokens are never persisted or logged.
- **Short TTL Expiration:** Reset tokens expire after 15 minutes, enforced by both application check (`expiresAt < new Date()`) and MongoDB TTL index (`expireAfterSeconds: 0`).
- **Atomic Single-Use Consumption:** Password resets atomically match `consumedAt: null` and set `consumedAt = new Date()`, preventing concurrent replay attacks.
- **Session Family Invalidation:** Upon successful password reset, `revokeAllUserSessions(userId, "password_reset")` marks all active session families as revoked in MongoDB and registers negative cache entries in Redis.
- **Notification on Change:** A confirmation email is dispatched immediately following a successful password update.

### 13.2 Email Service Configuration
In local development and test environments, transactional emails are recorded in memory and logged to structured logs for verification. In production (`NODE_ENV === "production"`), development mock logging is strictly disabled. When `EMAIL_DELIVERY_ENABLED=true`, missing SMTP credentials will abort production startup.

```bash
# Production Email Transport Configuration
EMAIL_DELIVERY_ENABLED="true"
SMTP_HOST="smtp.sendgrid.net" # or AWS SES, Mailgun, Postmark
SMTP_PORT="587"
SMTP_USER="apikey"
SMTP_PASS="<your-sendgrid-or-ses-api-key>"
SMTP_FROM="SkillHill Security <no-reply@skillhill.dev>"
SMTP_SECURE="true"
```

If SMTP credentials are not yet provisioned (`EMAIL_DELIVERY_ENABLED=false` or unconfigured), password reset requests log an operational warning and safely return the standard generic response to prevent account enumeration leaks.

---

## 14. Atomic Rate Limiting Engine & Degraded Fallback Behavior

### 14.1 Distributed Atomic Redis Lua Primitive
To eliminate race conditions between `INCR` and `EXPIRE` in distributed multi-instance deployments, SkillHill uses an atomic Redis Lua script:
```lua
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
return {current, ttl}
```
This guarantees that keys are never left without an expiration if an API process restarts during an increment.

### 14.2 Resilient In-Memory Fallback
If Redis becomes temporarily unreachable:
- Rate limiters do **not** fail open.
- The system immediately switches to an in-memory sliding-window limiter.
- Storage is strictly bounded (capped at 50,000 keys with automatic expired-entry eviction) to prevent memory exhaustion.
- Errors are logged to Pino structured logging with `[RateLimiter:RedisFallback]` alert level.

---

## 15. NoSQL & ReDoS Query Hardening

All search parameters (`req.query.search`) across problem catalogs, contest lists, and administrator user moderation pass through `escapeRegex(input, maxLength)`:
```ts
export function escapeRegex(input: unknown, maxLength = 100): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim().slice(0, maxLength);
  if (!trimmed) return null;
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
```
This guarantees:
1. Special regex metacharacters (`(`, `[`, `*`, `+`, `^`, `$`) cannot cause `SyntaxError` crashes.
2. Catastrophic backtracking patterns (ReDoS) are completely neutralized.
3. Search inputs cannot inject arbitrary MongoDB query operators.

---

## 16. Judge-Worker Sandbox Isolation Architecture

### 16.1 Concrete Isolation Controls Enforced
1. **Container Hardening (`docker-compose.yml` & `Dockerfile.worker`):**
   - **Non-Root Execution:** Worker process runs as unprivileged user `node` (UID: 1000, GID: 1000).
   - **Read-Only Root Filesystem:** Root filesystem mounted strictly read-only (`read_only: true`).
   - **Ephemeral Writable Storage:** Temporary sandbox workspaces reside entirely on an in-memory tmpfs mount (`/tmp/skillhill-sandboxes:size=256M,mode=1777`), ensuring zero persistence and fast I/O cleanup.
   - **Linux Capabilities Dropped:** All capabilities dropped (`cap_drop: [ALL]`), preventing privilege escalation.
   - **No New Privileges:** `security_opt: [no-new-privileges:true]` prevents setuid escalation.
   - **Resource Quotas:** Hard limits enforced by Docker engine (`pids_limit: 128`, `mem_limit: 1024m`, `cpus: 2.0`).

2. **Kernel Namespace Isolation via Bubblewrap (`bwrap`):**
   - Packaged in `Dockerfile.worker` via Debian Bookworm package repository.
   - Invoked dynamically by `CodeRunner` for user solution execution.
   - **Network Cut-Off:** `--unshare-net` completely strips network interfaces for the user process. Submitted code cannot communicate with MongoDB, Redis, the host, or the public Internet.
   - **Filesystem Confinement:** System binaries are mounted read-only (`--ro-bind /usr /usr`, etc.); the application directory (`/app`) is excluded and invisible to submitted code; only the temporary sandbox directory is bound writable.
   - **Namespace Confinement:** `--unshare-pid`, `--unshare-ipc`, `--unshare-uts`, and `--die-with-parent` guarantee process containment.

3. **Untrusted Code Execution Guard (`JUDGE_ISOLATION_REQUIRED`):**
   - In production or when `JUDGE_ISOLATION_REQUIRED=true`, `CodeRunner` inspects the host runtime for `bwrap`.
   - If high-security sandbox isolation is unavailable (e.g. running directly on a Windows host without Linux containerization), untrusted execution is **explicitly blocked** with `system_error` and a clear operational diagnostic.
   - In local development (`JUDGE_ISOLATION_REQUIRED=false`), `CodeRunner` falls back to the subprocess runner with stripped environment secrets (`process.env` stripped of MongoDB/Redis/JWT secrets), 512 KB output cap, and process timeouts.

---

## 17. Production Release Readiness Checklist

- [x] **Stack Preservation**: Next.js 16.4.2, React 19.3.1, Express, TypeScript, MongoDB, Redis.
- [x] **Financial Safety**: `PAYMENT_ENABLED=false` enforced across environment, Zod schema, and wallet routes.
- [x] **Zero Hardcoded Secrets**: No database URLs, OAuth secrets, JWT secrets, or production passwords in git.
- [x] **Admin Isolation**: Distinct `/admin/login`, isolated `sh_admin_session` cookie, and server-side CLI provisioning (`npm run admin:provision`).
- [x] **Password Recovery**: Anti-enumeration forgot-password, 15-min SHA-256 token hashing, atomic one-time consumption, and session family revocation.
- [x] **Atomic Rate Limiting**: Redis Lua script primitive with bounded in-memory sliding-window fallback.
- [x] **NoSQL / ReDoS Injection Neutralization**: `escapeRegex` applied across problems, contests, and admin controllers.
- [x] **Judge Sandbox Safeguards**: `bubblewrap` namespace isolation (`--unshare-net`), `read_only` rootfs, `tmpfs` RAM disk, `pids_limit: 128`, and `JUDGE_ISOLATION_REQUIRED` execution blocker.
- [x] **Theme & Responsiveness**: Dark mode default, legible light theme, and responsive mobile navigation across 320px–1280px.
- [x] **Google OAuth 2.0 Pipeline**: PKCE S256, timing-safe state validation, ID token verification, open-redirect defense, and concurrent creation recovery.
- [ ] **External Google Cloud Credentials**: Requires developer to populate `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Google Cloud Console.
- [ ] **External SMTP Credentials**: Requires developer to populate `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` for live email dispatch.
- [ ] **Production Domain Verification**: Configure authorized origins (`https://yourdomain.com`) and redirect URI (`https://api.yourdomain.com/api/auth/oauth/google/callback`) in Google Cloud Console.

---

## 18. Free Tier Deployment Playbook: Vercel + Render + MongoDB Atlas + Upstash Redis

This section provides a complete, beginner-friendly guide to deploying SkillHill for free using:
- **Next.js Frontend:** [Vercel](https://vercel.com) (Hobby Free Tier)
- **Express Backend API:** [Render](https://render.com) (Free Web Service)
- **Database:** [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) (Free M0 Shared Cluster)
- **Cache & Rate Limiting:** [Upstash Redis](https://upstash.com) (Free Serverless Redis)

```
[ Browser / Player Client ]
         │
         │  Same-Origin HTTPS Requests (Cookies: sh_user_session, sh_admin_session)
         ▼
┌────────────────────────────────────────────────────────┐
│  Vercel Frontend (@skillhill/web)                     │
│  Domain: https://skillhill.vercel.app                  │
│                                                        │
│  - Serves Next.js UI, static assets, SSR               │
│  - Proxy Rewrites (next.config.mjs):                  │
│      /api/:path*     ──► Render API /api/:path*        │
│      /uploads/:path* ──► Render API /uploads/:path*    │
│      /health/:path*  ──► Render API /health/:path*     │
└────────────────────────────────────────────────────────┘
         │
         │  Secure Server-to-Server Proxy / HTTPS
         ▼
┌────────────────────────────────────────────────────────┐
│  Render API Web Service (@skillhill/api)               │
│  Domain: https://skillhill-api.onrender.com            │
│  Port: Render platform PORT (listens on 0.0.0.0)       │
│  Trust Proxy: app.set("trust proxy", 1)                │
└──────────────┬──────────────────────────┬──────────────┘
               │                          │
               ▼                          ▼
┌──────────────────────────────┐ ┌──────────────────────────────┐
│  MongoDB Atlas (M0 Replica)  │ │  Upstash Redis (Serverless)  │
│  URI: mongodb+srv://...      │ │  URI: rediss://default:...   │
│  Transactions & ACID Data    │ │  Rate Limiting & Auth Cache  │
└──────────────────────────────┘ └──────────────────────────────┘
```

### 18.1 Key Architecture Decisions for Free Tier

1. **Safe Same-Origin `/api` Proxy through Vercel:**
   Because Vercel (`*.vercel.app`) and Render (`*.onrender.com`) use different Public Suffix domains, browsers block cross-domain session cookies (`SameSite=Lax`). SkillHill configures Next.js `rewrites()` in `next.config.mjs` to proxy `/api/*` requests through the Vercel domain. This means:
   - Cookies remain strictly **Host-Only** on the Vercel domain.
   - No weak `SameSite=None` cookies or partitioned credentials are required.
   - `COOKIE_DOMAIN` is intentionally left **empty** in Render environment variables.
2. **Untrusted Code Execution Safety (`CODE_EXECUTION_ENABLED=false`):**
   Render free tier does not include root access or Linux `bwrap` (Bubblewrap) namespace sandboxes. To prevent arbitrary code execution on your API server, code execution is explicitly disabled via `CODE_EXECUTION_ENABLED=false`. The UI displays a clear advisory banner that live judging requires deploying the judge-worker service.
3. **Password Reset Email Delivery (`EMAIL_DELIVERY_ENABLED=false`):**
   Until you configure an SMTP provider (e.g. Resend, SendGrid, AWS SES), email delivery remains disabled. Reset requests return generic success messages to prevent account enumeration leaks.
4. **Custom Avatar Storage:**
   Render free tier disks are ephemeral (files are erased when the service restarts). To use custom profile pictures in production, provide Cloudinary credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`). If unconfigured, the API protects against data loss by keeping custom avatar uploads disabled.

---

### 18.2 Step 1: Provision External Cloud Services (Atlas & Upstash)

#### A. MongoDB Atlas (Free M0 Cluster)
1. Sign up at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
2. Create a free **M0 Cluster** (select any nearby AWS/GCP region).
3. Under **Security > Database Access**:
   - Create a database user (e.g., `skillhill_user`) with a strong password. Note this password.
4. Under **Security > Network Access**:
   - Click **Add IP Address** > Choose **Allow Access from Anywhere** (`0.0.0.0/0`) so Render can connect.
5. Under **Deployment > Database > Connect**:
   - Choose **Drivers** (Node.js). Copy the connection string. It looks like:
     ```
     mongodb+srv://skillhill_user:<password>@cluster0.abcde.mongodb.net/skillhill?retryWrites=true&w=majority
     ```
   - Replace `<password>` with your database user password, and ensure the database name is `/skillhill`.

#### B. Upstash Redis (Free Serverless Database)
1. Sign up at [upstash.com](https://upstash.com).
2. Click **Create Database**:
   - Name: `skillhill-redis`
   - Region: Select region closest to your Render/MongoDB region.
   - TLS: **Enabled** (checked).
3. Under **Details > Connect Details**:
   - Copy the **ioredis** or **Node.js** connection string starting with `rediss://`:
     ```
     rediss://default:<password>@<endpoint>.upstash.io:6379
     ```

---

### 18.3 Step 2: Deploy Backend Express API on Render

1. Sign up at [render.com](https://render.com) and link your GitHub repository.
2. Click **New +** > **Web Service**.
3. Select your SkillHill repository.
4. Configure the service settings:
   - **Name:** `skillhill-api` (or your choice)
   - **Region:** Closest to your MongoDB Atlas region (e.g. Oregon or Frankfurt)
   - **Branch:** `main`
   - **Root Directory:** *(Leave completely blank so Render builds from monorepo root)*
   - **Runtime:** `Node`
   - **Build Command:**
     ```bash
     npm install --include=dev && npx turbo run build --filter=@skillhill/api
     ```
     > [!NOTE]
     > `--include=dev` is mandatory on Render because Render runs with `NODE_ENV=production`. In production mode, standard `npm install` omits `devDependencies` (which contains monorepo build tools such as `turbo` and `typescript`). Using `--include=dev` guarantees the locally locked `turbo` binary and compilation tools are installed at the monorepo root.
   - **Start Command:**
     ```bash
     npm run start --workspace=@skillhill/api
     ```
   - **Instance Type:** `Free`
5. Click **Advanced** > Configure Health Check:
   - **Health Check Path:** `/health/live` (or `/health/ready`)
6. Add the following **Environment Variables** in Render dashboard:

| Key | Value | Explanation |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables production security guardrails |
| `PORT` | `5000` | Render injects `PORT`; Express binds to `0.0.0.0` |
| `API_BASE_URL` | `https://skillhill-api.onrender.com` | Your Render service URL |
| `FRONTEND_URL` | `https://<your-app>.vercel.app` | Your Vercel frontend URL (update after Vercel setup) |
| `CORS_ORIGINS` | `https://<your-app>.vercel.app` | Allowed browser origins |
| `MONGODB_URI` | `mongodb+srv://...` | From Step 1A (MongoDB Atlas) |
| `REDIS_URL` | `rediss://...` | From Step 1B (Upstash Redis) |
| `JWT_ACCESS_SECRET` | *(Random 32+ char string)* | Generate: `openssl rand -base64 32` |
| `JWT_REFRESH_SECRET` | *(Different 32+ char string)* | Generate: `openssl rand -base64 32` |
| `ENCRYPTION_KEY` | *(Random 64 hex char string)* | Generate: `openssl rand -hex 32` |
| `COOKIE_SECURE` | `true` | Secure cookies over HTTPS |
| `COOKIE_DOMAIN` | *(Leave empty)* | Host-only cookie for Vercel same-origin proxy |
| `PAYMENT_ENABLED` | `false` | Required platform safety rule |
| `EMAIL_DELIVERY_ENABLED` | `false` | Disabled until SMTP credentials are provided |
| `CODE_EXECUTION_ENABLED` | `false` | Disables untrusted code execution while judge worker is undeployed |
| `JUDGE_ISOLATION_REQUIRED` | `true` | Enforces isolation runtime checks |

7. Click **Create Web Service**. Wait for the build to finish. Once deployed, verify:
   - `https://<your-render-url>/health/live` returns `{"status":"ok"}`.
   - `https://<your-render-url>/health/ready` returns `{"status":"ready","database":"connected"}`.

---

### 18.4 Step 3: Run Database Indexes & Initial Admin Provisioning

Once MongoDB Atlas is active, initialize indexes and create your initial admin account:

```bash
# Set temporary connection string to Atlas in your local terminal
# In Windows PowerShell:
$env:MONGODB_URI="mongodb+srv://skillhill_user:<password>@cluster0.abcde.mongodb.net/skillhill?retryWrites=true&w=majority"
$env:NODE_ENV="production"

# 1. Build all necessary MongoDB indexes (User, Problem, Contest, Session TTL)
npm run db:index --workspace=@skillhill/api

# 2. Provision the initial secure administrator account
npm run admin:provision --workspace=@skillhill/api -- --email="ops@yourdomain.com" --username="superadmin" --password="YourSecurePassword123!@#"
```

---

### 18.5 Step 4: Deploy Next.js Frontend on Vercel

1. Sign up at [vercel.com](https://vercel.com) and link your GitHub repository.
2. Click **Add New...** > **Project** > Import your repository.
3. In the project configuration screen:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** Click Edit and select `apps/web`.
   - **Build & Development Settings:**
     - Build Command: *(Leave default `next build` or `npm run build`)*
     - Output Directory: *(Leave default `.next`)*
     - Install Command: *(Leave default `npm install`)*
4. Under **Environment Variables**, configure:

| Key | Value | Explanation |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Production mode |
| `API_BASE_URL` | `https://skillhill-api.onrender.com` | Internal target URL used by Vercel `next.config.mjs` rewrites to proxy `/api/*` |
| `NEXT_PUBLIC_APP_URL` | `https://<your-app>.vercel.app` | Public canonical URL of your Vercel deployment |
| `NEXT_PUBLIC_API_URL` | *(Leave empty/blank)* | When left blank, frontend browser requests use same-origin relative `/api` paths |
| `NEXT_PUBLIC_CODE_EXECUTION_ENABLED` | `false` | Informs problem workspace UI to display judge unavailable advisory banner |

> [!TIP]
> **Turborepo Cache Keying:** `API_BASE_URL` is tracked in `turbo.json` under `tasks.build.env` so that modifying the backend Render URL automatically busts the build cache and updates Next.js rewrites.
>
> **Resolving `npm warn Unknown env config "cache-dir"` on Vercel:**
> If Vercel build logs show `npm warn Unknown env config "cache-dir"`, check **Vercel Project Settings > Environment Variables**. This warning occurs when `npm_config_cache_dir` or `NPM_CONFIG_CACHE_DIR` is set (an option from Yarn or pnpm). In npm, the setting is `cache` (or `npm_config_cache`), not `cache-dir`. Simply remove `NPM_CONFIG_CACHE_DIR` / `npm_config_cache_dir` from the Vercel Environment Variables.
>
> **Render Free-Tier Cold-Start Handling:**
> Render's free Web Service plan automatically spins down the Express API container after 15 minutes of inactivity. When a cold container receives a request, spin-up and database connection establishment take 30–50 seconds. To provide a seamless user experience on the free tier without external cron pingers or paid plans:
> - **Background Warm-up:** The Next.js login and registration forms initiate a silent, non-blocking probe to `/health/ready` upon page load, waking the Render instance before the user finishes typing credentials.
> - **OAuth Pre-flight Guard:** Clicking Google or GitHub login probes `/health/ready` through Vercel's same-origin proxy instead of immediately navigating to an unready backend (which would trigger a raw Vercel 502 Bad Gateway screen).
> - **Progressive Feedback & Double-Click Guard:** The visitor sees a live status banner (*"Waking up Skill Hill's server… This can take up to a minute on the free hosting plan."*), buttons are disabled against double-clicks, and requests retry with progressive backoff up to a 65-second bounded timeout.
> - **Seamless Continuation:** As soon as `/health/ready` reports HTTP 200 `{ status: "ready" }`, the frontend initiates the backend OAuth route (`/api/auth/oauth/:provider`), which creates fresh CSRF/PKCE state and redirects to the identity provider cleanly.

5. Click **Deploy**. Vercel will build `@skillhill/contracts`, `@skillhill/ui`, and `@skillhill/web` and assign your production domain (`https://<your-app>.vercel.app`).
6. **Important Post-Deploy Hookup:**
   - Return to your **Render Web Service** dashboard.
   - Update `FRONTEND_URL` and `CORS_ORIGINS` to your exact Vercel URL (e.g. `https://<your-app>.vercel.app`).
   - Click **Save Changes** so Render restarts with the updated origin.

---

### 18.6 Step 5: OAuth 2.0 Provider Registration Checklist

Once your Vercel hostname is assigned (e.g., `https://skillhill-demo.vercel.app`), register the callback URLs:

#### Google OAuth 2.0 Credentials
1. Go to [Google Cloud Console](https://console.cloud.google.com/) > **APIs & Services > Credentials**.
2. Click your OAuth 2.0 Web Client ID (or create one):
   - **Authorized JavaScript origins:**
     - `https://<your-app>.vercel.app`
   - **Authorized redirect URIs:**
     - `https://<your-app>.vercel.app/api/auth/oauth/google/callback`
3. Add the resulting credentials to your **Render** environment variables:
   - `GOOGLE_CLIENT_ID="<client-id>.apps.googleusercontent.com"`
   - `GOOGLE_CLIENT_SECRET="<client-secret>"`
   - `GOOGLE_REDIRECT_URI="https://<your-app>.vercel.app/api/auth/oauth/google/callback"`

#### GitHub OAuth App Credentials
1. Go to GitHub > **Settings > Developer Settings > OAuth Apps > New OAuth App**:
   - **Application name:** `SkillHill Production`
   - **Homepage URL:** `https://<your-app>.vercel.app`
   - **Authorization callback URL:** `https://<your-app>.vercel.app/api/auth/oauth/github/callback`
2. Add the resulting credentials to your **Render** environment variables:
   - `GITHUB_CLIENT_ID="<client-id>"`
   - `GITHUB_CLIENT_SECRET="<client-secret>"`
   - `GITHUB_REDIRECT_URI="https://<your-app>.vercel.app/api/auth/oauth/github/callback"`




