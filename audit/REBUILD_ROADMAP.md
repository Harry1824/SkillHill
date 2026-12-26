# SkillHill — Phased Rebuild Roadmap & Migration Plan

## Executive Overview

This roadmap defines the step-by-step strategy for rebuilding **SkillHill** cleanly in an isolated repository or staged workspace. 

The strategy prioritizes **continuous verification**, **zero feature regressions**, and **strict adherence to `AI_rules.md`** (including the 600-line component limit, OWASP security guardrails, and type contracts).

---

## 1. Roadmap Milestones Overview

```
Milestone 1: Monorepo Foundation & Contract Schemas
    ↓
Milestone 2: Shared UI Design System & Component Library
    ↓
Milestone 3: Backend Modular Monolith (Auth, Wallet, Contests, Admin)
    ↓
Milestone 4: Isolated Judge Worker & Sandbox Execution
    ↓
Milestone 5: Unified Next.js Frontend (Site + Admin Route Groups)
    ↓
Milestone 6: End-to-End Integration, Payment Sandbox & Load Testing
    ↓
Milestone 7: Production Cutover & Deployment
```

---

## 2. Detailed Milestone Specifications

### Milestone 1: Monorepo Foundation & Shared Contracts
- **Goal**: Establish the monorepo root, package manager configuration, TypeScript standards, and `@skillcontest/shared-types`.
- **Tasks**:
  1. Initialize Turborepo with npm workspaces: `apps/*`, `packages/*`.
  2. Configure root `tsconfig.base.json`, `eslint.config.mjs`, and Prettier.
  3. Migrate and clean `@skillcontest/shared-types`:
     - Define strict TypeScript interfaces for `User`, `Contest`, `Problem`, `Submission`, `Wallet`, `Transaction`, and `LeaderboardEntry`.
     - Define Zod validation schemas for all incoming HTTP request bodies and query parameters.
  4. Ensure `npm run typecheck` and `npm run lint` pass cleanly with zero warnings.
- **Acceptance Criteria**:
  - `npm run typecheck` passes across all packages.
  - Package exports in `package.json` resolve seamlessly across Windows and Linux environments without symlink hacks.

---

### Milestone 2: Shared UI Design System & Tokens
- **Goal**: Consolidate the 4 fragmented UI libraries into a single, high-fidelity `@skillcontest/ui` package matching `design.md`.
- **Tasks**:
  1. Configure Tailwind CSS with the canonical SkillHill dark palette:
     - Background: `#09090b` (Zinc 950)
     - Cards: `#18181b` (Zinc 900)
     - Primary Accent: `#10b981` (Emerald 500)
     - Border: `#27272a` (Zinc 800)
  2. Port core Radix UI primitives:
     - `Button` (with variants: `primary`, `secondary`, `outline`, `ghost`, `danger`)
     - `Input` & `Textarea`
     - `Dialog` / `Modal` (accessible focus trap, Escape to close)
     - `Badge` (difficulty: `Easy`, `Medium`, `Hard`; verdicts: `AC`, `WA`, `TLE`, etc.)
     - `Card` & `CardHeader` / `CardContent`
     - `Table` (with sorting and pagination wrappers)
  3. Verify accessibility: WCAG 2.2 AA contrast compliance and full keyboard navigation.
- **Acceptance Criteria**:
  - All primitives render in Storybook or isolation test harness.
  - Zero duplicate button/modal implementations across the repository.

---

### Milestone 3: Backend Modular Monolith
- **Goal**: Rebuild the Express TypeScript API with encapsulated modules, clean error handling, and robust security middleware.
- **Tasks**:
  1. **Core Middleware**:
     - Helmet with strict CSP headers.
     - CORS restricted to allowed web client origins.
     - Fail-open / fallback Redis rate limiting with standard RFC 7807 problem details.
     - Centralized error handler and Pino structured JSON logger.
  2. **Auth Module**:
     - Password hashing with Bcrypt (12 rounds).
     - Short-lived access token + httpOnly refresh token cookie rotation.
     - Role-based access control middleware (`requireAuth`, `requireRole`).
     - Fix OAuth pre-account takeover (require verification before linking).
  3. **Wallet Module**:
     - Multi-document MongoDB ACID transactions for deposits, deductions, and payouts.
     - Strict KYC verification guard on payouts > ₹500.
     - Razorpay webhook verification with SHA-256 HMAC and idempotency keys.
  4. **Contest & Problem Module**:
     - Contest scheduling, participant registration, and status transitions.
     - Problem CRUD with hidden test case masking for non-admin requests.
     - Redis Sorted Set leaderboard implementation with $O(\log N)$ updates.
- **Acceptance Criteria**:
  - Port and pass the existing **484 unit tests**.
  - 100% of routes return proper HTTP status codes and Zod validation errors.

---

### Milestone 4: Isolated Judge Worker & Code Execution
- **Goal**: Implement the standalone worker service for executing untrusted user code safely.
- **Tasks**:
  1. Setup BullMQ consumer listening to `submission:queue` on Redis.
  2. Implement Docker runner with strict cgroups and namespace flags:
     - `--network=none`
     - `--memory=256m`
     - `--cpus=1.0`
     - `--read-only` with ephemeral `/tmp` tmpfs
     - `--user=1000:1000`
  3. Compile and run test cases against Python, C++, Java, and JavaScript runtimes.
  4. Implement memory, time, and exit status parsers.
  5. Publish real-time verdict events via Redis Pub/Sub to the API Socket.IO server.
- **Acceptance Criteria**:
  - Fork bomb (`:(){ :|:& };:`) is killed instantly without affecting host.
  - Network egress attempt (e.g. `curl google.com`) fails immediately.
  - Memory hog (`malloc(1GB)`) triggers `MLE` (Memory Limit Exceeded).
  - Infinite loop triggers `TLE` (Time Limit Exceeded) accurately at 2.0s limit.

---

### Milestone 5: Unified Next.js Frontend
- **Goal**: Rebuild the frontend as a single Next.js 16 App Router application uniting player and admin interfaces.
- **Tasks**:
  1. **Routing Setup**:
     - `(site)`: Landing, Contests, Arena, Profile, Wallet, Legal pages.
     - `(admin)`: Admin Dashboard, Contests, Problems, Users, Logs.
     - Edge Middleware to enforce role access for `(admin)`.
  2. **Page Decomposition (600-line Rule)**:
     - Decompose `profile/page.tsx` into 5 separate tab components (<250 lines each).
     - Decompose `page.tsx` into modular landing section components (<200 lines each).
     - Decompose `arena/page.tsx` into Editor, Console, and Drawer subcomponents.
  3. **Arena Experience**:
     - Integrate `@monaco-editor/react` with local language definitions.
     - Socket.IO hooks for live test case execution and verdict updates.
     - Real-time countdown timer synchronized with server timestamp.
- **Acceptance Criteria**:
  - Zero files exceed 600 lines across the entire frontend.
  - Zero hydration mismatches in production build.
  - Lighthouse performance score > 90 on mobile and desktop.

---

### Milestone 6: End-to-End Verification & Load Testing
- **Goal**: Verify full end-to-end user journeys under simulated contest load.
- **Tasks**:
  1. **Automated E2E Tests (Playwright)**:
     - User registration → KYC submission → Wallet deposit (Razorpay mock).
     - Contest registration → Waiting room → Arena live coding → Test run → Final submission.
     - Leaderboard score update → Contest completion → Prize distribution.
  2. **Security & Penetration Audit**:
     - Verify cookie security flags (`httpOnly`, `Secure`, `SameSite=Strict`).
     - Test IDOR vulnerabilities on `/users/:id` and `/wallets/:id`.
     - Test rate limit triggers on `/auth/login` and `/submissions/run`.
  3. **Load Testing**:
     - Simulate 500 concurrent users polling leaderboards and submitting code.
- **Acceptance Criteria**:
  - 100% of Playwright E2E tests pass.
  - Zero security findings rated High or Critical.

---

### Milestone 7: Production Cutover & Deployment
- **Goal**: Seamless deployment to production environment with zero data loss.
- **Tasks**:
  1. Provision managed MongoDB Atlas cluster and Redis Cloud instance.
  2. Deploy API and Judge Worker services to container orchestration (Docker Compose or AWS ECS).
  3. Deploy Next.js web application to Vercel or Node.js container behind Cloudflare.
  4. Perform test data verification against staging database.
  5. DNS cutover and SSL certificate provisioning.
- **Acceptance Criteria**:
  - Health check endpoint `/health` responds with 200 OK.
  - Production monitoring (Pino / Sentry) active and receiving telemetry.

---

## 3. Data Migration and Rollback Strategy

### 3.1. Database Compatibility (Zero-Migration Approach)
- Because the rebuild maintains the identical MongoDB document structure for `users`, `contests`, `problems`, `wallets`, and `transactions`, **no data transformation is necessary**.
- The new API can point directly to the existing MongoDB database without dropping collections.
- The zombie field `User.walletBalance` will simply be ignored by the new Mongoose schema.

### 3.2. Rollback Plan
- If unexpected regressions occur during cutover:
  1. Revert DNS records to point back to the previous deployment.
  2. The database remains fully backward-compatible with the previous codebase because no schemas were modified destructively.
