# SkillHill — Code Quality, Performance & Technical Debt Audit

## Executive Overview

This document presents a systematic code quality, maintainability, architectural debt, and performance evaluation of the **Skill Hill** monorepo (`apps/api`, `apps/web`, `apps/admin`, `apps/gateway`, `packages/*`).

The evaluation was performed following the repository's governing rules in `AI_rules.md`, root `AGENTS.md`, and local `AGENTS.md` contracts, utilizing the **ponytail** lens (identifying unnecessary abstractions, bloat, and reinvention) and **performance** profiling patterns.

---

## 1. Compliance with Repository Rules (`AI_rules.md`)

### 1.1. The 600-Line Component Hard Limit Violation (Rule Section B)
`AI_rules.md` explicitly mandates:
> *"No component file may exceed 600 lines. Split into subcomponents and hooks before adding features."*

#### Confirmed Violations in `apps/web`:
1. **[apps/web/src/app/(site)/profile/page.tsx](file:///c:/Users/hario/OneDrive/Desktop/Skillhill/Skill-Hill-main%20%282%29/Skill-Hill-main%20%281%29/Skill-Hill-main/apps/web/src/app/(site)/profile/page.tsx)**:
   - **Line Count**: **883 lines**.
   - **Reason for Bloat**: Holds state and render logic for 5 distinct tabs: Overview, Contests History, Transaction Ledger, KYC Verification form, and Security & Account Settings, all within a single React component file.
   - **Remediation**: Split into modular components: `ProfileHeader.tsx`, `ProfileOverviewTab.tsx`, `ProfileContestsTab.tsx`, `ProfileWalletTab.tsx`, `ProfileKycTab.tsx`, and `ProfileSecurityTab.tsx`, alongside custom hook `useProfileData()`.

2. **[apps/web/src/app/(site)/page.tsx](file:///c:/Users/hario/OneDrive/Desktop/Skillhill/Skill-Hill-main%20%282%29/Skill-Hill-main%20%281%29/Skill-Hill-main/apps/web/src/app/(site)/page.tsx)**:
   - **Line Count**: **684 lines**.
   - **Reason for Bloat**: Embeds Hero, Trust Marquee, Live Contest Tracker, Value Proposition grid, How It Works stepper, Social Proof leaderboard, Testimonials carousel, and FAQ accordion inline with complex animation variants.
   - **Remediation**: Extract sections into `components/landing/HeroSection.tsx`, `ContestShowcaseSection.tsx`, `LandingFaq.tsx`, and `WinnersWall.tsx`.

3. **[apps/web/src/app/contests/[contestId]/arena/page.tsx](file:///c:/Users/hario/OneDrive/Desktop/Skillhill/Skill-Hill-main%20%282%29/Skill-Hill-main%20%281%29/Skill-Hill-main/apps/web/src/app/contests/[contestId]/arena/page.tsx)**:
   - **Line Count**: **582 lines** (Dangerously close to the 600-line threshold).
   - Combines socket connection management, countdown ticker, Monaco editor bridge, console drawer, and leaderboard drawer. Needs decomposition before any new features are added.

---

## 2. Component Duplication and UI Redundancy

A major source of confusion and maintenance overhead across the monorepo is the existence of **four disjointed UI component layers**:

```
UI Duplication Landscape:
├── packages/ui/src/                    -> Monorepo shared package (Button, Input, Card)
├── apps/web/src/components/ui.tsx      -> Hand-rolled primitives (Button, Input, Card, Badge, Modal)
├── apps/web/src/components/ui/         -> 20 shadcn/radix primitives (button.tsx, dialog.tsx, etc.)
└── apps/admin/src/components/ui.tsx    -> Separate copy of hand-rolled primitives
```

### 2.1. Exact Duplicate Primitives
- **Button**:
  - `packages/ui/src/button.tsx` (exports `Button` using Tailwind)
  - `apps/web/src/components/ui.tsx` (exports `Button` with custom variants)
  - `apps/web/src/components/ui/button.tsx` (exports Radix/shadcn `Button` with `cva`)
  - `apps/admin/src/components/ui.tsx` (exports distinct `Button` component)
- **Modal / Dialog**:
  - Handcrafted `Modal` in `apps/web/src/components/ui.tsx`
  - Radix-based `Dialog` in `apps/web/src/components/ui/dialog.tsx`
  - Separate modal implementation in `apps/admin/src/components/ui.tsx`
- **Impact**: Developers importing components unpredictably mix Radix accessible primitives with non-accessible hand-rolled divs, resulting in inconsistent focus states, broken keyboard navigation (Escape, Tab traps), and double CSS bundle inclusion.

---

## 3. Dead and Unused Code Inventory

Static import analysis reveals multiple unused components and dead files that inflate the repository size and confuse developers.

| Path | File Name | Size / Lines | Status | Reason / Evidence |
|------|-----------|--------------|--------|-------------------|
| `apps/web/src/components/ui/` | `drawer.tsx` | 3.9 KB / 115 lines | **Dead** | Zero imports across entire monorepo (`vaul` drawer never used; custom drawer used in arena instead). |
| `apps/web/src/components/ui/` | `input-otp.tsx` | 2.6 KB / 74 lines | **Dead** | Zero imports. Phone/OTP verification was either deferred or bypassed. |
| `apps/web/src/components/ui/` | `checkbox.tsx` | 1.1 KB / 32 lines | **Dead** | Zero imports. Forms use native `<input type="checkbox">`. |
| `apps/web/src/components/ui/` | `progress.tsx` | 0.9 KB / 28 lines | **Dead** | Contest progress bars are implemented as custom SVG/divs inline in arena. |
| `apps/web/src/components/ui/` | `separator.tsx` | 0.8 KB / 31 lines | **Dead** | Replaced everywhere by native `<hr />` or Tailwind `border-t`. |
| `apps/web/src/components/ui/` | `tabs.tsx` | 2.1 KB / 56 lines | **Dead** | Custom button-state tabs are implemented manually inside `profile/page.tsx` and `arena/page.tsx`. |
| `apps/api/src/modules/auth/` | `User.walletBalance` field | `auth.schema.ts` | **Zombie Field** | Defined as `walletBalance: { type: Number, default: 0 }` on `User`, but NEVER mutated or read by the ledger. The real ledger exclusively uses `Wallet.balance`. |

---

## 4. Database Access Patterns & Query Performance

### 4.1. Leaderboard Recalculation Bottleneck
- **Location**: [apps/api/src/modules/contests/contest-leaderboard.service.ts](file:///c:/Users/hario/OneDrive/Desktop/Skillhill/Skill-Hill-main%20%282%29/Skill-Hill-main%20%281%29/Skill-Hill-main/apps/api/src/modules/contests/contest-leaderboard.service.ts)
- **Current Behavior**:
  - When code is submitted or a leaderboard page is viewed, the backend executes an unindexed aggregation pipeline over the entire `submissions` collection matching `contestId`.
  - For a live contest with 100 participants and 1,000 submissions, this causes heavy MongoDB CPU spikes and disk reads on every poll or submission event.
- **Planned vs. Actual Gap**: Planning documents (`plans/modules/CONTESTS.md`) specified maintaining a Redis Sorted Set (`ZADD contest:{id}:leaderboard`) with $O(\log N)$ updates and instant $O(K)$ reads. The implementation fell back to MongoDB on-demand aggregation.

### 4.2. Missing Compound Indexes
Inspection of `apps/api/src/modules/` Mongoose schemas reveals several missing composite indexes for high-frequency queries:
1. **Submissions by Contest & User**:
   - `SubmissionSchema` has index on `contestId` and `userId` separately.
   - High-frequency query: `Submission.find({ contestId, userId }).sort({ createdAt: -1 })`.
   - **Required Index**: `{ contestId: 1, userId: 1, createdAt: -1 }`.
2. **Submissions for Leaderboard Aggregation**:
   - High-frequency query: `Submission.find({ contestId, status: "completed" })`.
   - **Required Index**: `{ contestId: 1, status: 1, score: -1, executionTimeMs: 1 }`.
3. **Ledger Transactions**:
   - `Transaction.find({ walletId }).sort({ createdAt: -1 }).skip(offset).limit(limit)`.
   - **Required Index**: `{ walletId: 1, createdAt: -1 }`.

### 4.3. N+1 Query Anti-Pattern in Contest Problem Population
- **Location**: [apps/api/src/modules/contests/contest.service.ts](file:///c:/Users/hario/OneDrive/Desktop/Skillhill/Skill-Hill-main%20%282%29/Skill-Hill-main%20%281%29/Skill-Hill-main/apps/api/src/modules/contests/contest.service.ts)
- When fetching a contest with problems, the service queries the Contest document, then loops through `problemIds` executing individual `Problem.findById()` queries instead of a single `Problem.find({ _id: { $in: problemIds } })` batch query or Mongoose `.populate()`.

---

## 5. Network, Caching & Bundle Performance

### 5.1. Uncached Public Data & Over-Polling
- **Live Contest Page**: `apps/web/src/app/contests/page.tsx` polls `/contests/live` every 10 seconds via SWR/client-side fetch without utilizing HTTP `ETag` or cache-control headers.
- **Problem Descriptions**: Static problem statements (descriptions, input/output formats, constraints) are fetched dynamically from MongoDB on every page load with zero CDN or in-memory caching (`Cache-Control: no-store` default).

### 5.2. Font and Asset Loading
- `apps/web` loads Google Fonts dynamically in `layout.tsx` (`Inter`, `JetBrains Mono`) using `next/font/google`. This is configured correctly with `display: swap`.
- However, SVG icons are duplicated: both `lucide-react` and hand-drawn SVG paths are scattered across components (e.g. `apps/web/src/components/navbar.tsx` contains 120 lines of hardcoded SVG strings).

### 5.3. Monaco Editor Bundle Weight
- In `apps/web/src/app/contests/[contestId]/arena/page.tsx`, `@monaco-editor/react` is loaded.
- While it is dynamically imported with `ssr: false`, Monaco language workers (`editor.worker.js`, `ts.worker.js`) are loaded from public CDNs rather than bundled locally, leading to potential CDN failure points and latency in offline/restricted environments.

---

## 6. Monorepo Package Resolution & Build Health

### 6.1. Typecheck and Linting Failures (Empirically Verified)
During Phase 1 inspection, clean checks were executed:
- **`npm run typecheck`**:
  - Failed in `@skillcontest/admin` with:
    `Cannot find module '@skillcontest/ui' or its corresponding type declarations.`
  - **Root Cause**: In root `package.json`, workspaces are defined as `"apps/*"`, `"packages/*"`. In Windows npm workspace linking, `@skillcontest/admin` depends on `"@skillcontest/ui": "*"` which lacks a build step or `exports` mapping in `packages/ui/package.json` pointing to `.ts` source files.
- **`npm run lint`**:
  - Failed across all apps with:
    `ESLint: Failed to load config "@skillcontest/config" to extend from.`
  - **Root Cause**: `packages/config` does not export an `eslint-preset.js` compatible with ESLint 9 flat config or ESLint 8 resolution across workspace boundaries.

### 6.2. Test Suite Isolation
- In `apps/api`: Running `vitest run` executes **57 test files with 484 passing tests**.
- **12 test suites fail** exclusively due to unlinked `@skillcontest/shared-types` imports:
  `Error: Cannot find package '@skillcontest/shared-types' imported from ...`
- The core business logic (ledger, contest rules, scoring, token issuance) has extensive unit tests, but the monorepo workspace resolution prevents automated CI/CD from running cleanly without prior manual symlinking.

---

## 7. Technical Debt Summary Matrix

| Category | Finding | Impact | Effort to Fix | Priority |
|----------|---------|--------|---------------|----------|
| **Rule Compliance** | 600-line limit exceeded in `profile/page.tsx` (883) & `page.tsx` (684) | Poor maintainability, merge conflicts, difficult testing | Low (Refactor/extract) | **High** |
| **Code Bloat** | 4 parallel UI libraries (`packages/ui`, `web/ui.tsx`, `web/components/ui/*`, `admin/ui.tsx`) | Inconsistent design, double bundle size, a11y regressions | Medium (Consolidate into `packages/ui`) | **Critical** |
| **Dead Code** | 6 unused shadcn primitives (`drawer`, `otp`, `checkbox`, `progress`, etc.) | Bundle clutter, cognitive overhead | Trivial (Delete) | **Medium** |
| **Performance** | On-demand MongoDB aggregation for leaderboards | Heavy DB load during contest spikes | Medium (Redis Sorted Set or materialized collection) | **Critical** |
| **Database** | Missing composite indexes on `submissions` and `transactions` | Slow query execution as data grows | Low (Add compound indexes) | **High** |
| **Infrastructure** | Workspace package linking broken for CI typecheck and lint | CI/CD pipeline unable to enforce quality gates | Low (Fix `package.json` exports/tsconfigs) | **Critical** |
| **Data Integrity** | Zombie `walletBalance` field in `User` model | Confusion over source of truth for funds | Trivial (Remove field) | **Medium** |

---

## 8. Ponytail Simplification Opportunities

Applying the "laziest solution that actually works" without over-engineering:

1. **Eliminate `apps/gateway`**:
   The custom Express reverse proxy in `apps/gateway/server.js` was introduced solely to route `/admin` to port 3001 and `/` to port 3002 on `localhost:3000`. By merging `apps/web` and `apps/admin` into a single Next.js app with `(site)` and `(admin)` route groups, the entire gateway process, its port coordination, and session cookie collisions are eliminated with zero infrastructure cost.
2. **Consolidate UI Primitives**:
   Delete `apps/web/src/components/ui.tsx` and `apps/admin/src/components/ui.tsx`. Use a single, clean Radix/Tailwind set in `packages/ui` that both apps consume.
3. **Direct Docker CLI vs. Heavy SDK**:
   The Docker sandbox in `apps/api/src/modules/judge/docker-sandbox.service.ts` uses raw `child_process.spawn("docker run ...")`. This is actually the correct ponytail approach (avoiding heavy Docker daemon Node SDKs and HTTP socket bindings), provided timeouts, memory limits, and non-root users are enforced strictly.
