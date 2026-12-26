# SkillHill — System Architecture Specification

## 1. System Topology Overview

SkillHill is structured as a **modular monolith** with an **isolated execution daemon** and a **unified Next.js frontend**, organized within an npm workspace monorepo.

```mermaid
graph TD
    subgraph Client Tier
        UserBrowser["User Browser (Desktop / Mobile)"]
        StaffBrowser["Staff Browser (Admin Console)"]
    end

    subgraph Frontend Tier: apps/web (Next.js 15+ App Router - Port 3000)
        EdgeGuard["Next.js Edge Middleware (Cookie & Role Guard)"]
        SiteRoutes["(site) Route Group: Landing, Contests, Arena, Profile, Wallet"]
        AdminRoutes["(admin) Route Group: Staff Dashboard, Problem Studio, Audit Logs"]
        SharedUI["@skillhill/ui (Tailwind CSS + Design Tokens)"]
    end

    subgraph API Tier: apps/api (Express Modular Monolith - Port 5000)
        SecMiddleware["Security Layer (Helmet, CORS, Request Logger, Error Handler)"]
        HealthModule["Health Module (Uptime, Memory, Status)"]
        AuthModule["Auth & RBAC Module (JWT, Cookies, Google/GitHub OAuth)"]
        ContestModule["Contests & Arena Module"]
        ProblemModule["Problems & Test Case Management"]
        SubmissionModule["Submissions & Status Tracking"]
        WalletModule["Wallet & Ledger Module (ACID Transactions)"]
        AdminModule["Admin Moderation & Audit Trail"]
    end

    subgraph Data & Queue Tier
        MongoDB[("MongoDB 7.0 (Persistent State, Transactions)")]
        Redis[("Redis 7.0 (BullMQ Submission Queue, Pub/Sub, Cache)")]
    end

    subgraph Execution Tier: apps/judge-worker (Isolated Daemon)
        JudgeWorker["Judge Worker Daemon (BullMQ Consumer)"]
        DockerEngine["Docker Engine / gVisor Runtime"]
        EphemeralSandbox["Ephemeral Container (--network=none, --read-only, 256MB)"]
    end

    UserBrowser -->|HTTP / HTTPS| EdgeGuard
    StaffBrowser -->|HTTP / HTTPS| EdgeGuard
    EdgeGuard --> SiteRoutes
    EdgeGuard --> AdminRoutes
    SiteRoutes --> SharedUI
    AdminRoutes --> SharedUI

    SiteRoutes -->|REST API / Refresh Cookie| SecMiddleware
    AdminRoutes -->|REST API / Staff Cookie| SecMiddleware

    SecMiddleware --> HealthModule
    SecMiddleware --> AuthModule
    SecMiddleware --> ContestModule
    SecMiddleware --> ProblemModule
    SecMiddleware --> SubmissionModule
    SecMiddleware --> WalletModule
    SecMiddleware --> AdminModule

    AuthModule & ContestModule & ProblemModule & WalletModule & AdminModule --> MongoDB
    ContestModule & SubmissionModule --> Redis

    Redis -->|Dequeue Submission Job| JudgeWorker
    JudgeWorker -->|Spawn Sandbox| DockerEngine
    DockerEngine --> EphemeralSandbox
    JudgeWorker -->|Verdict Pub/Sub| Redis
```

---

## 2. Monorepo Organization & Component Responsibilities

| Component | Path | Responsibility | Implementation Status (Stage A) |
| :--- | :--- | :--- | :--- |
| **Unified Web** | `apps/web` | Next.js 15+ App Router platform hosting both player routes `(site)` and staff operations `(admin)` under distinct layouts. | **Implemented**: Shell initialized with layout, design tokens, error boundary, edge middleware, and responsive navigation. |
| **API Backend** | `apps/api` | Express TypeScript Modular Monolith providing REST APIs, validation, logging, and security headers. | **Implemented**: Server bootstrap, Zod env validation, Pino logger with redaction, Helmet/CORS, centralized error handling, and `/health` endpoints. |
| **Judge Worker** | `apps/judge-worker` | Autonomous code execution worker running outside the API process to safely execute untrusted code. | **Implemented**: Worker daemon bootstrap, environment validation, and formal sandbox isolation policy. |
| **Shared Contracts** | `packages/contracts` | TypeScript definitions, Zod validation schemas, error envelopes, and paise currency invariants. | **Implemented**: Full contract definitions for Auth, Contests, Problems, Submissions, and Wallet. |
| **Shared UI** | `packages/ui` | Accessible UI component primitives conforming to `design.md` design tokens. | **Implemented**: Button, Input, Card, Badge, StatCard, EmptyState, ErrorBanner, Skeleton, and Spinner. |
| **Shared Config** | `packages/config` | Shared TypeScript compiler options (`base.json`, `node.json`, `react.json`). | **Implemented**: Base and platform-specific tsconfigs. |

---

## 3. Key Architectural Decisions & Rationale

### 3.1. Elimination of Reverse Proxy Gateway (`apps/gateway`)
- **Problem in Legacy**: The legacy codebase ran 3 separate dev servers (`apps/web` on 3002, `apps/admin` on 3001, `apps/gateway` on 3000). The gateway routed traffic based on inspected `Referer` headers, causing chunk mismatches and shared cookie collisions (SEC-01).
- **Decision**: Consolidate `apps/web` and `apps/admin` into a single Next.js App Router application (`apps/web`) utilizing route groups: `(site)` for players and `(admin)` for staff.
- **Benefits**:
  - Eliminates the reverse proxy process completely.
  - Reduces dev server overhead and memory footprint.
  - Allows unified styling while keeping route layouts and guards strictly separated.

### 3.2. Strict Session Namespace Isolation (SEC-01 Mitigation)
- **Problem in Legacy**: Web and admin used identical cookie names (`accessToken`, `refreshToken`), causing logging into admin to overwrite the player session.
- **Decision**: Distinct cookie names are enforced across the platform:
  - Player session: `sh_user_session`
  - Staff session: `sh_admin_session`
- **Security Guard**: Staff cookies are scoped and checked server-side with RBAC verification on privileged endpoints.

### 3.3. Separation of Untrusted Code Execution (SEC-11 Mitigation)
- **Problem in Legacy**: The public Express API process directly spawned Docker commands using the host Docker socket.
- **Decision**: Decouple judge execution into `apps/judge-worker`. The API enqueues submission jobs into Redis (`submission:queue`). The worker consumes jobs, interacts with the Docker daemon, and publishes verdicts back via Redis Pub/Sub.
- **Benefit**: If an attacker attempts container escape or memory exhaustion, only the isolated judge worker process is impacted; the API, financial transactions, and user sessions remain fully operational.
