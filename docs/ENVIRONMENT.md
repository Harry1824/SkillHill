# SkillHill — Environment Configuration Specification

All environment variables are validated at application startup using **Zod schemas**. If a required variable is missing or malformed, the process immediately halts with a descriptive error report.

---

## 1. Environment Variables by Application

### 1.1. Common Core Runtimes

| Variable | Consumed By | Type | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | All Apps | `"development"` \| `"test"` \| `"production"` | `"development"` | Active runtime environment mode. |
| `PORT` | `apps/api` | Integer | `5000` | Port for the Express API server. |

### 1.2. Frontend Web Application (`apps/web`)

| Variable | Consumed By | Required in Prod | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Client / Server | Yes | Canonical public URL of the web app (e.g. `https://skillhill.dev`). |
| `NEXT_PUBLIC_API_URL` | Client / Server | Yes | Base URL of the backend API (e.g. `https://api.skillhill.dev`). |

### 1.3. API Backend (`apps/api`)

| Variable | Consumed By | Required in Prod | Description |
| :--- | :--- | :--- | :--- |
| `API_BASE_URL` | Server | Yes | Internal/External base URL for the API. |
| `CORS_ORIGINS` | Server | Yes | Comma-separated allowlist of origins permitted to access the API. |
| `JWT_ACCESS_SECRET` | Server | Yes (min 32 chars) | HMAC SHA-256 secret for short-lived access tokens. Default dev secret rejected in prod. |
| `JWT_REFRESH_SECRET`| Server | Yes (min 32 chars) | Secret for rotating refresh tokens. Default dev secret rejected in prod. |
| `ENCRYPTION_KEY` | Server | Yes (32-byte hex) | Cryptographic key used to encrypt Indian KYC fields at rest (AES-256-GCM). |
| `USER_COOKIE_NAME` | Server | No (`sh_user_session`) | Cookie key for player sessions. |
| `ADMIN_COOKIE_NAME`| Server | No (`sh_admin_session`)| Cookie key for staff administrative sessions. |
| `COOKIE_SECURE` | Server | Yes in prod | When `true`, enforces `Secure` attribute on auth cookies. |
| `MONGODB_URI` | Server | Yes in prod | MongoDB connection string (supports replica sets for ACID transactions). |
| `REDIS_URL` | Server | Yes in prod | Redis connection URI for job queues and rate-limiting. |
| `PAYMENT_ENABLED` | Server | No (`false`) | Global financial gate. Must remain `false` until Stage F. |

### 1.4. Judge Worker Daemon (`apps/judge-worker`)

| Variable | Consumed By | Required in Prod | Description |
| :--- | :--- | :--- | :--- |
| `REDIS_URL` | Worker | Yes in prod | Redis connection to listen for `submission:queue`. |
| `JUDGE_CONCURRENCY` | Worker | No (`2`) | Maximum number of concurrent code execution sandboxes. |
| `JUDGE_DEFAULT_TIMEOUT_MS` | Worker | No (`2000`) | Default execution wall-clock time limit in milliseconds. |
| `JUDGE_MAX_MEMORY_MB` | Worker | No (`256`) | Maximum memory cap per execution container (256MB). |
| `JUDGE_CPU_QUOTA` | Worker | No (`1.0`) | CPU allocation per container (1.0 core). |

---

## 2. Production Security Invariants

1. **Insecure Secret Rejection**: If `NODE_ENV === "production"`, `apps/api/src/config/env.ts` explicitly asserts that neither `JWT_ACCESS_SECRET` nor `JWT_REFRESH_SECRET` contains default fallback strings.
2. **Never Commit Secrets**: The `.env` file is excluded from Git via `.gitignore`. Always distribute secrets via encrypted secret managers or secure CI/CD pipelines.
