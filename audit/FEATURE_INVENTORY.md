# SkillHill — Complete Feature Inventory

This document provides a comprehensive inventory of all features discovered across the codebase, classified by actual implementation and runtime status.

---

## 1. Classification Taxonomy

1. **Implemented and verified**: Code exists, tested by test suites or manual verification, working end-to-end.
2. **Implemented in code but not runtime-verified**: Full frontend and backend code exists, but requires external services or live environment (e.g. Docker daemon, live Razorpay, SMTP) to execute.
3. **Partially implemented**: Part of the feature exists (e.g. API endpoint exists but frontend UI is missing, or vice-versa).
4. **Planned or documented only**: Mentioned in `plans/` or README, but no actual code exists.
5. **Mocked or hardcoded**: Feature is simulated using static lists, mock delays, or in-memory stubs.
6. **Disabled by configuration**: Implemented in code, but intentionally blocked by central feature flags (e.g. `PAYMENT_ENABLED=false`).
7. **Broken or apparently unused**: Code is present in repository but unreferenced, unimported, or has broken imports.

---

## 2. Public Website & Design

| Feature | Description | File Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Marketing Homepage** | Hero section with motion reveals, stats countup, how-it-works, FAQs, CTA | `apps/web/src/app/(site)/page.tsx` | Implemented and verified |
| **Live Contests Carousel** | Dynamic carousel displaying currently active and upcoming contests | `apps/web/src/components/contest-card.tsx` | Implemented and verified |
| **Winners Marquee Wall** | Animated ticker showing recent winner names and prize earnings | `apps/web/src/components/marketing.tsx` (`Marquee`) | Implemented and verified |
| **Customer Support WhatsApp** | Deep-link buttons with pre-filled support text for general/payment/contest | `apps/web/src/lib/whatsapp.ts`, `components/whatsapp-button.tsx` | Implemented and verified |
| **Why Choose Us Section** | Feature grid loaded from backend CMS (`GET /why-choose-us`) | `apps/api/src/modules/whyChooseUs/`, `watermelon-ui/feature-3.tsx` | Implemented and verified |
| **FAQ Section** | Accordion FAQ loaded from backend CMS (`GET /faqs`) | `apps/api/src/modules/faq/`, `watermelon-ui/faq-6.tsx` | Implemented and verified |
| **Brand Identity & Theme** | Dark/Light mode toggle, Tailwind v4 HSL tokens, Inter & JetBrains Mono | `apps/web/src/app/globals.css`, `design.md` | Implemented and verified |
| **Static Legal Pages** | Privacy Policy and Terms of Service | `apps/web/src/app/(site)/privacy/`, `/terms/` | Implemented and verified |
| **Custom 404 & Error** | Branded not-found and error handling boundaries | `apps/web/src/app/not-found.tsx`, `error.tsx` | Implemented and verified |
| **Dynamic SEO Metadata** | OpenGraph tags, dynamic title templates, sitemap.xml, robots.txt | `apps/web/src/app/sitemap.ts`, `robots.ts`, `layout.tsx` | Implemented and verified |

---

## 3. Users & Authentication

| Feature | Description | File Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Email/Password Signup** | Registration with Zod validation, bcrypt password hashing, Turnstile | `apps/api/src/modules/auth/routes/auth.routes.ts` | Implemented and verified |
| **HttpOnly Cookie Auth** | 15-minute access token, 7-day single-use refresh token in HttpOnly cookies | `apps/api/src/utils/cookies.ts`, `apps/web/src/lib/api.ts` | Implemented and verified |
| **Token Refresh Rotation** | Refresh token rotation on each use, reuse detection with automatic purge | `apps/api/src/modules/auth/services/auth-jwt.ts` | Implemented and verified |
| **Google OAuth 2.0** | OAuth code exchange, CSRF state verification via Redis, user upsert | `apps/api/src/modules/auth/services/auth-google.service.ts` | Implemented in code (needs credentials) |
| **GitHub OAuth 2.0** | GitHub code exchange, verified email check, user profile linking | `apps/api/src/modules/auth/services/auth-github.service.ts` | Implemented in code (needs credentials) |
| **Email Verification OTP** | 6-digit OTP generation, Redis 10-minute TTL, Nodemailer SMTP delivery | `apps/api/src/modules/auth/services/auth-otp.service.ts` | Implemented in code (needs SMTP credentials) |
| **Forgot / Reset Password** | Password reset link with 15-minute token in Redis, session invalidation | `apps/api/src/modules/auth/services/auth.service.ts` | Implemented in code (needs SMTP credentials) |
| **Profile Management** | First/last name update, avatar upload to Cloudflare R2 via Sharp WebP | `apps/api/src/modules/auth/routes/auth.routes.ts`, `utils/upload.ts` | Implemented in code (needs R2 credentials) |
| **Account Soft Deletion** | Sets `deletedAt` timestamp, revokes all sessions, marks account inactive | `apps/api/src/modules/auth/services/auth.service.ts` | Implemented and verified |
| **Role-Based Access (RBAC)**| `user`, `creator`, and `admin` roles checked by `requireRole` middleware | `apps/api/src/modules/auth/middleware/auth.middleware.ts` | Implemented and verified |
| **First-Admin Bootstrap** | CLI script to create or elevate an administrator account | `apps/api/src/scripts/bootstrap-admin.ts` | Implemented and verified |

---

## 4. Problems & Coding Workspace

| Feature | Description | File Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Practice Problem Explorer**| Public catalog with difficulty, type (coding/mcq), and language filters | `apps/web/src/app/(site)/problems/page.tsx`, `problem.service.ts` | Implemented and verified |
| **CodeMirror 6 Editor** | Syntax highlighting, line numbers, customizable indentation, dark theme | `apps/web/src/components/workspace/code-editor.tsx` | Implemented and verified |
| **Multi-Language Support** | C++, Java, Python, JavaScript, TypeScript templates & execution configs | `apps/api/src/modules/judge/languages.ts`, `workspace/starter-templates.ts` | Implemented and verified |
| **Local Draft Persistence** | Debounced auto-save to `localStorage` per `[userId]:[problemId]:[language]` | `apps/web/src/components/workspace/use-code-draft.ts` | Implemented and verified |
| **MCQ Question Solving** | Radio selection, 1-point scoring, immediate submission | `apps/web/src/components/problem-viewer.tsx`, `submission.service.ts` | Implemented and verified |
| **Docker Isolated Judge** | Container with no network, read-only root, UID 1000, 256MB RAM, 1 CPU | `apps/api/src/modules/judge/docker/sandbox.ts` | Implemented in code (requires Docker daemon) |
| **Async Submission Queue** | Upstash Redis job queue polling with direct in-memory fallback | `apps/api/src/modules/judge/judge.queue.ts`, `judge.worker.ts` | Implemented and verified |
| **Real-Time Verdict Push** | Authenticated Socket.IO events (`queued` → `running` → `completed`) | `apps/api/src/sockets/submission.socket.ts`, `web/use-submission-socket.ts` | Implemented and verified |
| **Polling Fallback** | Automatic 1-second interval HTTP polling fallback if WebSockets fail | `apps/web/src/components/workspace/results-panel.tsx` | Implemented and verified |
| **Submission History** | Last 10 submissions per user/problem with execution metrics and verdicts | `apps/web/src/components/workspace/results-panel.tsx` | Implemented and verified |

---

## 5. Contests & Leaderboards

| Feature | Description | File Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Contest Lifecycle** | Strict state machine: `draft` → `active` → `frozen` → `settled` / `cancelled` | `apps/api/src/modules/contest/contest.service.ts` | Implemented and verified |
| **Contest Participation** | Join contest check: status active, within timeframe, not full, fee deducted | `apps/api/src/modules/contest/participation.service.ts` | Implemented and verified |
| **Server-Timed Freezing** | Scheduled Upstash Redis delayed job freezes contest at `endTime` | `apps/api/src/jobs/contest.queue.ts`, `jobs/contest.worker.ts` | Implemented and verified |
| **Real-Time Countdown** | Synced workspace countdown timer with auto-submit / disable on expiry | `apps/web/src/app/(focus)/contests/[id]/workspace/page.tsx` | Implemented and verified |
| **Leaderboard Calculations**| Standard competition ranking: highest score first, ties broken by time | `apps/api/src/modules/leaderboard/leaderboard.service.ts` | Implemented and verified |
| **Contest Cancellation** | Auto-refunds entry fees for all joined participants back to wallets | `apps/api/src/modules/contest/contest.service.ts` (`cancelContest`) | Implemented and verified |

---

## 6. Administration Portal

| Feature | Description | File Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Admin Operations Shell** | Dedicated navigation sidebar, responsive drawer, protected layout | `apps/admin/src/components/shell.tsx`, `sidebar.tsx` | Implemented and verified |
| **Contest Management** | List, create, edit drafts, publish, manually freeze, settle, or cancel | `apps/admin/src/app/admin/contests/` | Implemented and verified |
| **Problem Management** | Add/edit coding & MCQ problems, manage public/hidden test cases, images | `apps/admin/src/app/admin/contests/[id]/problems/` | Implemented and verified |
| **User Account Moderation**| View users, filter by role/status, toggle `active`/`flagged`/`banned` | `apps/admin/src/app/admin/users/page.tsx` | Implemented and verified |
| **KYC Review Queue** | Review submitted PAN, bank account, and UPI details; approve or reject | `apps/admin/src/app/admin/kyc/page.tsx` | Implemented and verified |
| **Payment Ledger & Refunds**| Search transactions, inspect payment orders, trigger Razorpay refunds | `apps/admin/src/app/admin/payments/page.tsx` | Implemented and verified |
| **Language Catalog CMS** | Enable/disable judge languages, edit compile/run command templates | `apps/admin/src/app/admin/languages/page.tsx` | Implemented and verified |
| **Site Content CMS** | Upload site logo, add/edit "Why Choose Us" items, banners, and FAQs | `apps/admin/src/app/admin/site/page.tsx` | Implemented and verified |
| **Audit Log Trail** | Query immutable audit entries by actor, action, and resource | `apps/admin/src/app/admin/audit/page.tsx` | Implemented and verified |

---

## 7. Wallet, Payments & Prizes

| Feature | Description | File Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Central Wallet Ledger** | Double-entry ledger: deposits, contest fees, prize wins, refunds, payouts | `apps/api/src/modules/wallet/wallet.service.ts` | Implemented and verified |
| **Atomic Balance Guard** | `$inc` with `{ status: "active", balance: { $gte: amount } }` preventing overdraft | `apps/api/src/modules/wallet/wallet.service.ts` | Implemented and verified |
| **Payment Order Creation** | Generates Razorpay order, persists payment record with unique receipt | `apps/api/src/modules/payment/payment.service.ts` | Disabled by configuration (`PAYMENT_ENABLED=false`) |
| **Payment Webhook Capture** | Validates HMAC-SHA256 signature, idempotently credits wallet balance | `apps/api/src/modules/webhook/razorpay.webhook.ts` | Implemented and verified |
| **Automatic Prize Split** | Top-10 winners split net pool (gross minus 10% platform fee) per share table | `apps/api/src/modules/prize/prize.service.ts` | Implemented and verified |
| **Prize Tie Splitting** | Participants tied at rank $N$ split the combined share equally | `apps/api/src/modules/prize/prize.service.ts` | Implemented and verified |
| **Razorpay Payouts (UPI)** | Creates RazorpayX contact and fund account, dispatches withdrawal | `apps/api/src/modules/payment/payout.service.ts` | Implemented in code (needs RazorpayX credentials) |
| **Payout Status Webhook** | Asynchronously processes `payout.processed` and `payout.failed` webhooks | `apps/api/src/modules/payment/payout.service.ts` | Planned only (documented in ponytail comment) |
