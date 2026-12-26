# SkillHill — Executive Summary & Project Audit

## 1. Executive Overview

**SkillHill** is an online competitive programming platform designed for the Indian developer market. Its core business proposition is hosting skill-based coding contests with a nominal entry fee (₹20 = 2,000 paise), real-time automated code evaluation, live scoreboards, and automated wallet prize distributions.

This document represents the Phase 1 comprehensive audit of the reference codebase. As mandated, **this audit was conducted purely defensively and non-destructively**: no application code, database records, environment variables, or package dependencies were altered.

---

## 2. Current Technology Stack

| Layer | Technologies & Frameworks | Details & Runtimes |
| :--- | :--- | :--- |
| **Monorepo & Build** | Turborepo v2.3.3, NPM Workspaces | Node.js v20+/v22+, `npm@11.9.0` |
| **Reverse Proxy** | Node.js HTTP/net Gateway | Port `3000` routing to `apps/web` (3002), `apps/admin` (3001), `apps/api` (4000) |
| **Player Web App** | Next.js 16.3.3 (App Router), React 19, Tailwind CSS v4 | TanStack Query v5, Motion (Framer Motion v11), Lucide React |
| **Admin Portal** | Next.js 16.3.3 (App Router), React 19, Tailwind CSS v4 | TanStack Query v5, Radix UI primitives |
| **API Backend** | Express v4.21.1, TypeScript 5.6.3, Node.js ESM | Socket.IO v4.8.1, Zod v3.24.1, Helmet v8, Pino v9 |
| **Database** | MongoDB (v6.0+/7.0+) via Mongoose v8.9.2 | 15 Mongoose collections with schema validations |
| **Cache & Queue** | Upstash Redis (REST API via `@upstash/redis` v1.38.2) | Polling-based JobQueue for contest freeze/settle and judging |
| **Code Sandbox** | Docker Engine via Dockerode v5.0.1 | Ephemeral containers, UID 1000, `NetworkMode: "none"`, read-only root |
| **Payment Gateway** | Razorpay Node SDK v2.9.5 & RazorpayX API | Active checkout strictly held via `PAYMENT_ENABLED=false` |
| **External Integrations** | Cloudflare Turnstile, Cloudflare R2, WhatsApp Deep-links | Google & GitHub OAuth 2.0, Nodemailer (Gmail SMTP) |

---

## 3. Major Strengths of the Reference Implementation

1. **Strict Financial Accounting in Paise**: All monetary amounts across the database, validation schemas, and wallet ledger are stored as non-negative integers in paise (₹1 = 100 paise), completely preventing floating-point inaccuracies.
2. **Defensive Docker Sandbox Architecture**: Submitted code executes in fresh Docker containers with root filesystem set to read-only, all Linux capabilities dropped (`CapDrop: ["ALL"]`), user mapped to non-root UID 1000, memory limited to 256MB–1GB, 1 CPU quota, 50 PID limit, and zero network access (`NetworkMode: "none"`).
3. **Rigorous Webhook Cryptographic Verification**: The Razorpay webhook handler captures the raw body bytes (`req.rawBody`) before JSON parsing and validates the HMAC-SHA256 signature using `Razorpay.validateWebhookSignature`. Unsigned or tampered requests are immediately rejected.
4. **Resilient Double-Entry Ledger Principles**: The wallet service uses single atomic MongoDB operations (`findOneAndUpdate` with `$inc` and precondition filters `{ status: "active", balance: { $gte: amount } }`) and compensations for duplicate idempotent operations.
5. **Clear Separation of Run vs. Submit**: "Run" executes against public test cases only and cannot alter participant scores or leaderboards; "Submit" evaluates both public and hidden test cases and updates official competition rankings.
6. **Robust Customer Escalation Pathway**: Direct deep-links to official WhatsApp support (`+91 7479934748`) with pre-filled message templates are woven through the navigation, footer, contact page, and payment hold notices.

---

## 4. Major Identified Risks and Architecture Flaws

1. **Shared Session Collision (Web & Admin on Port 3000)**: Both the player platform (`apps/web`) and admin portal (`apps/admin`) run under `http://localhost:3000` via the gateway and use identical cookie names (`accessToken` and `refreshToken`) scoped to `Path=/`. Logging in to the admin portal overwrites the player session cookie, and vice-versa.
2. **Rate Limiter Fail-Closed Availability Trap**: In `apps/api/src/middlewares/rate-limiter.ts`, if Upstash Redis is unreachable or credentials are unconfigured, `consume()` throws, causing the error catch-block to return HTTP 429 to 100% of user traffic, completely locking down authentication and submission flows.
3. **Admin Token Exposure**: While `auth.routes.ts` deliberately omits JWTs from JSON responses, `auth-admin-auth.routes.ts` transmits raw `{ user, tokens }` in the response body, violating the project DOX security contract.
4. **Insecure OAuth Account Linking**: When an existing unverified email account exists, logging in with Google or GitHub silently links the OAuth identity to the existing account without requiring proof of password or account ownership.
5. **Decrypted KYC Exposure Endpoint**: `GET /auth/kyc/details` exposes decrypted plain-text PAN, bank account numbers, IFSC codes, and UPI IDs, directly conflicting with rule D in `AI_rules.md` ("Never returned in any API response").
6. **Component Line-Limit Violations**: Several key frontend components violate the mandatory 600-line rule: `apps/web/src/app/(site)/profile/page.tsx` (883 lines) and `apps/web/src/app/(site)/page.tsx` (684 lines).
7. **Monorepo Workspace Link Breakage**: `node_modules/@skillcontest` workspace symlinks were unlinked on Windows, causing `npm run typecheck` in admin and `npm run lint` across all packages to fail with missing module errors.
8. **Gateway Architecture Fragility**: The Node.js gateway (`apps/gateway/server.js`) relies on inspecting the HTTP `Referer` header to distinguish whether Next.js `/_next/` chunks belong to `apps/web` or `apps/admin`.

---

## 5. Unresolved Questions & Environmental Limits

- **Docker Desktop Availability**: Docker execution could not be live-tested in the current environment because the Docker daemon was not running on the local host pipe (`npipe:////./pipe/docker_engine`).
- **External Provider Secrets**: Production credentials for Upstash Redis, Razorpay live keys, Cloudflare Turnstile, and Cloudflare R2 are unconfigured in `.env`, triggering mock fallbacks or controlled error handling.
- **RazorpayX Payout Settlement**: RazorpayX webhook callbacks (`payout.processed`, `payout.failed`, `payout.reversed`) are not yet implemented in code; withdrawal requests remain in `pending` status once dispatched.

---

## 6. Recommended Rebuild Strategy

1. **Consolidate Web & Admin into a Single Next.js 16 Application**:
   - Eliminate `apps/gateway` and eliminate the fragile port proxying.
   - Use Next.js route groups `(site)` for players and `(admin)/admin` for staff.
   - Distinct cookie names (`sh_user_session` vs. `sh_admin_session`) to guarantee complete session isolation.
2. **Transition Backend to a Clean Feature-Module Modular Monolith**:
   - Maintain Express + TypeScript with domain-driven modules (`auth`, `contest`, `problem`, `submission`, `wallet`, `payment`, `prize`).
   - Standardize error handling and eliminate all raw token leakage.
3. **Decouple the Judge into an Autonomous Worker Service**:
   - Extract `modules/judge` into `apps/judge-worker` that communicates solely via an isolated queue (Upstash QStash or Redis), completely isolating Docker socket privileges from the public HTTP server.
4. **Reconstruct Component Architecture According to Design Tokens**:
   - Decompose monolith pages into clean sub-components under 300 lines.
   - Build a true shared UI package (`packages/ui`) that exports the unified design system primitives documented in `design.md`.
