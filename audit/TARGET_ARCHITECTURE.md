# SkillHill — Clean Rebuild Target Architecture & Blueprint

## Executive Overview

This document presents the complete architectural specification for rebuilding **SkillHill**. The architecture preserves 100% of the existing user-facing features, routes, design system tokens, and business logic, while replacing the fragmented monorepo structure with a **modular monolith** and an **isolated judge execution worker**.

---

## 1. Architectural Decisions & Trade-Offs

### 1.1. Application Topology: Merged Next.js vs. Separate Admin App
- **Current State**:
  - `apps/web` (Next.js 16 on port 3002)
  - `apps/admin` (Next.js on port 3001)
  - `apps/gateway` (Express reverse proxy on port 3000)
  - **Fatal Flaw**: Both apps share `localhost:3000` via the gateway and use the same cookie names (`accessToken`, `refreshToken`), resulting in session collisions where logging into admin destroys the user session and vice versa.
- **Evaluated Options**:
  1. *Option A (Keep 3 separate apps)*: Fix cookie names (`admin_accessToken` vs `user_accessToken`) and maintain 3 running dev servers.
  2. *Option B (Modular Monolith Next.js 16)*: Consolidate `apps/web` and `apps/admin` into a single Next.js application using App Router route groups: `(site)` for players and `(admin)` for staff, eliminating `apps/gateway` entirely.
- **Decision: Option B (Single Next.js App with Route Groups)**.
  - **Rationale**:
    - Eliminates the reverse proxy layer (`apps/gateway`), saving memory and reducing networking latency.
    - Prevents port coordination bugs and cookie collision risks.
    - Next.js App Router route groups allow completely distinct layouts, middleware authentication guards, and theme wrappers without polluting each other.
    - Eliminates 4 duplicated UI component libraries, uniting them into one consistent Radix + Tailwind design system.

### 1.2. Core Backend: Express TypeScript Modular Monolith
- **Decision: Retain Express + TypeScript** structured as a strict **Modular Monolith**.
  - **Rationale**: The existing codebase has 484 passing unit tests and well-defined business logic for ledger transactions, prize calculations, and contest lifecycles. Rewriting in NestJS, Go, or Python introduces unnecessary migration risk.
  - **Structure**: Each feature is an encapsulated module (`auth`, `contests`, `problems`, `submissions`, `wallet`, `admin`, `notifications`) containing its own routes, controller, service, repository, and schema. Cross-module communication happens via typed service calls or an in-memory event emitter, preventing tight coupling.

### 1.3. Code Execution: Isolated Judge Worker Service
- **Decision: Separate the Code Execution Judge from the HTTP API**.
  - **Current State**: `apps/api` runs the Docker CLI directly from the API process via an Upstash REST queue polling loop.
  - **Target Architecture**:
    - The API enqueues submission jobs into Redis (`rpush submission:queue`).
    - An isolated **Judge Worker daemon** runs as a separate process or container with access to the Docker socket.
    - The Judge Worker picks up jobs, manages ephemeral containers with strict cgroups, memory caps (256MB), CPU limits (1.0 core), network isolation (`--net=none`), and non-root execution (`--user 1000:1000`).
    - The Judge Worker emits verdict events back to Redis pub/sub, which the API's Socket.IO server pushes to the browser in real time.
  - **Security Benefit**: If a malicious user manages to escape a container or cause memory exhaustion, only the Judge Worker is impacted; the API and payment services remain healthy.

---

## 2. High-Level Target Architecture Diagram

```mermaid
graph TD
    subgraph Client Tier
        Browser["User Browser (Desktop / Mobile)"]
        AdminBrowser["Admin Browser (Staff)"]
    end

    subgraph Frontend Tier: Next.js 16 App Router (Port 3000)
        Proxy["Next.js Middleware (Auth & Role Guard)"]
        SiteRoutes["(site) Route Group: Landing, Contests, Arena, Profile, Wallet"]
        AdminRoutes["(admin) Route Group: Contests, Problems, Users, Ledger, Audit"]
        SharedUI["Shared UI Tokens & Radix Components"]
    end

    subgraph API Tier: Express TypeScript Modular Monolith (Port 5000)
        APIGateway["Express Router & Security Middleware (Helmet, CORS, RateLimiter)"]
        AuthMod["Auth Module (JWT, Bcrypt, Google/GitHub OAuth)"]
        ContestMod["Contest & Arena Module"]
        ProblemMod["Problem Module"]
        WalletMod["Wallet & Ledger Module (ACID, Razorpay/RazorpayX)"]
        AdminMod["Admin Moderation & Audit Module"]
        SocketServer["Socket.IO Server (Real-time Arena & Leaderboards)"]
    end

    subgraph Data & Queue Tier
        MongoDB[("MongoDB 7.0 (Persistent State, Transactions)")]
        Redis[("Redis 7.0 (BullMQ Queue, Rate Limiting, Pub/Sub, Leaderboard Cache)")]
    end

    subgraph Execution Tier (Isolated Worker)
        JudgeWorker["Judge Worker Process (BullMQ Consumer)"]
        DockerDaemon["Docker Daemon (gVisor / runc sandbox)"]
        SandboxContainer["Ephemeral Container (--net=none, --read-only, --memory=256m)"]
    end

    Browser -->|HTTP / HTTPS| Proxy
    AdminBrowser -->|HTTP / HTTPS| Proxy
    Proxy --> SiteRoutes
    Proxy --> AdminRoutes
    SiteRoutes --> SharedUI
    AdminRoutes --> SharedUI

    SiteRoutes -->|REST API / Refresh Cookie| APIGateway
    AdminRoutes -->|REST API / Refresh Cookie| APIGateway
    Browser -->|WebSocket WSS| SocketServer

    APIGateway --> AuthMod
    APIGateway --> ContestMod
    APIGateway --> ProblemMod
    APIGateway --> WalletMod
    APIGateway --> AdminMod

    AuthMod & ContestMod & ProblemMod & WalletMod & AdminMod --> MongoDB
    ContestMod & SocketServer --> Redis
    ContestMod -->|Enqueue Submission| Redis

    Redis -->|Dequeue Job| JudgeWorker
    JudgeWorker -->|Spawn Safe Container| DockerDaemon
    DockerDaemon --> SandboxContainer
    JudgeWorker -->|Publish Verdict Event| Redis
    Redis -->|Pub/Sub Event| SocketServer
```

---

## 3. Recommended Repository Structure

A clean, predictable Monorepo structure using Turborepo and npm workspaces:

```
skillhill/
├── .github/
│   └── workflows/
│       ├── ci.yml                 # Lint, typecheck, unit tests, security scans
│       └── deploy.yml             # Docker build and production deployment
├── apps/
│   ├── web/                       # Unified Next.js 16 Web Application
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (site)/        # Player routes (Landing, Contests, Profile, Wallet, Legal)
│   │   │   │   ├── (admin)/       # Staff routes (Dashboard, Contests, Problems, Users, Logs)
│   │   │   │   ├── api/           # Next.js API routes (Turnstile verification, Webhooks)
│   │   │   │   ├── layout.tsx     # Root HTML, fonts, and theme providers
│   │   │   │   └── globals.css    # Clean Tailwind design tokens (Emerald / Zinc)
│   │   │   ├── components/
│   │   │   │   ├── site/          # Player-specific components (Arena, Countdown, Leaderboard)
│   │   │   │   ├── admin/         # Admin-specific components (DataTables, Forms, Stats)
│   │   │   │   └── shared/        # Cross-cutting UI (Navbar, Footer, Modals)
│   │   │   ├── hooks/             # Custom React hooks (useAuth, useArenaSocket, useWallet)
│   │   │   ├── lib/               # API client, SWR config, utils
│   │   │   └── middleware.ts      # Edge middleware route guard (JWT validation)
│   │   ├── package.json
│   │   ├── tailwind.config.ts
│   │   └── tsconfig.json
│   │
│   ├── api/                       # Express TypeScript Modular Monolith
│   │   ├── src/
│   │   │   ├── config/            # Validated env schema (Zod), logger, constants
│   │   │   ├── middlewares/       # Auth guard, RBAC, error handler, rate limiter, audit
│   │   │   ├── modules/           # Feature Modules (Self-contained)
│   │   │   │   ├── auth/          # User, KYC, Sessions, Refresh Tokens, OAuth
│   │   │   │   ├── contests/      # Contest lifecycle, Leaderboard, Arena state
│   │   │   │   ├── problems/      # Problem CRUD, Test cases, Tags, Constraints
│   │   │   │   ├── submissions/   # Code submission intake, status tracking
│   │   │   │   ├── wallet/        # Double-entry ledger, Razorpay webhooks, Payouts
│   │   │   │   ├── admin/         # Moderation, System metrics, Audit logs
│   │   │   │   └── notifications/ # Email (SMTP) & WhatsApp dispatch
│   │   │   ├── sockets/           # Socket.IO connection manager & rooms
│   │   │   ├── app.ts             # Express application setup
│   │   │   └── server.ts          # Server bootstrap & graceful shutdown
│   │   ├── vitest.config.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── judge-worker/              # Dedicated Code Execution Worker
│       ├── src/
│       │   ├── config/            # Worker config (Docker limits, timeout thresholds)
│       │   ├── consumer.ts        # Redis BullMQ consumer
│       │   ├── sandbox/           # Docker / container process controller
│       │   │   ├── docker-runner.ts
│       │   │   ├── compilers.ts   # Python, C++, Java, JS run commands
│       │   │   └── metrics.ts     # Memory, CPU, and exit status extractor
│       │   └── index.ts           # Worker entry point
│       ├── Dockerfile
│       └── package.json
│
├── packages/
│   ├── shared-types/              # Single source of truth for DTOs and Contracts
│   │   ├── src/
│   │   │   ├── auth.ts
│   │   │   ├── contests.ts
│   │   │   ├── problems.ts
│   │   │   ├── submissions.ts
│   │   │   ├── wallet.ts
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── ui/                        # Reusable Radix + Tailwind Component Primitives
│       ├── src/
│       │   ├── button.tsx
│       │   ├── input.tsx
│       │   ├── dialog.tsx
│       │   ├── badge.tsx
│       │   ├── card.tsx
│       │   └── index.ts
│       ├── package.json
│       └── tsconfig.json
│
├── docker-compose.yml             # Local dev environment (MongoDB, Redis, Judge)
├── turbo.json                     # Turborepo task pipeline
└── package.json                   # Root workspace manifest
```

---

## 4. Subsystem Design Specifications

### 4.1. Authentication & Session Management
- **Token Strategy**:
  - `accessToken`: Short-lived (15 minutes), stored in memory by frontend client, attached via `Authorization: Bearer <token>`.
  - `refreshToken`: Long-lived (7 days), stored in an `httpOnly`, `Secure`, `SameSite=Strict` cookie (`skillhill_rt`).
  - Refresh endpoint `/auth/refresh` validates token against MongoDB `RefreshToken` collection, revokes old token, issues new token pair (rotation).
- **Admin Access Control**:
  - Staff access is governed by the `role` enum (`admin`, `moderator`).
  - Next.js Edge Middleware checks role claims before serving any `(admin)` routes.
  - Express API RBAC middleware `requireRole(['admin'])` strictly verifies the JWT token on every privileged API route.

### 4.2. Double-Entry Wallet & Financial Ledger
- **ACID Transaction Guarantees**:
  - All balance movements (deposits, entry fee deductions, prize payouts, refund reversions) execute inside MongoDB multi-document transactions with `readConcern: 'majority'` and `writeConcern: 'majority'`.
- **Invariants**:
  - `Wallet.balance = totalCredits - totalDebits`.
  - Every transaction has an immutable counterpart record in `transactions` with `status: 'completed'`.
  - Payouts above ₹500 require verified KYC status (`kycStatus: 'approved'`).
- **Webhook Safety**:
  - Razorpay webhooks (`order.paid`) verify HMAC SHA-256 signatures before processing.
  - Duplicate webhook deliveries are guarded by an `idempotencyKeys` collection with unique index on `event_id`.

### 4.3. Code Execution Sandbox Isolation
- **Container Isolation Parameters**:
  - `--network=none` (Zero network access, prevents outbound data exfiltration or reverse shells).
  - `--memory=256m` and `--memory-swap=256m` (Strict memory ceiling, OOM killed if exceeded).
  - `--cpus=1.0` (Prevents CPU starvation of host system).
  - `--read-only` (Root filesystem is mounted read-only; only a transient 64MB `tmpfs` is mounted at `/tmp`).
  - `--user=1000:1000` (Non-root user execution).
  - `--security-opt=no-new-privileges` (Prevents privilege escalation).
  - Strict wall-clock execution timeout enforced by Node.js process kill (`SIGKILL` after `timeLimitMs + 1000ms`).

---

## 5. Technology Stack Selection & Validation

| Layer | Selected Technology | Version | Rationale |
|-------|---------------------|---------|-----------|
| **Frontend Framework** | Next.js App Router | 16.x | Native server components, fast routing, unified route groups for site and admin. |
| **Language** | TypeScript | 5.8+ | Strict type safety across client, server, and shared contracts. |
| **Styling** | Tailwind CSS + Radix UI | 3.4 / 1.x | Preserves exact dark theme aesthetic (`#09090b`, `#10b981`), zero runtime overhead. |
| **API Framework** | Express.js | 4.21+ | Battle-tested, lightweight, modular, already has 484 passing tests. |
| **Database** | MongoDB | 7.0+ | Document model fits rich contest/submission payloads; supports ACID transactions. |
| **ODM** | Mongoose | 8.x | Schema validation, type integration, pre/post hooks. |
| **Caching & Queues** | Redis + BullMQ | 7.0 / 5.x | High-throughput job queues for judge workers, sorted sets for leaderboards. |
| **Realtime** | Socket.IO | 4.8+ | Automatic fallback, room multiplexing for contest arenas. |
| **Code Sandbox** | Docker Engine | 26+ | Standard Linux cgroups and namespace isolation. |

---

## 6. Migration & Rebuild Principles

1. **Zero Data Loss**: Existing MongoDB collections (`users`, `contests`, `problems`, `wallets`, `transactions`, `submissions`) can be connected directly to the new API without requiring destructive data migrations.
2. **Contract Preservation**: All API request and response bodies match the existing endpoints so that the frontend can be migrated iteratively without breaking dependencies.
3. **Strict Compliance**: The rebuilt code must adhere to `AI_rules.md`, strictly maintaining the 600-line limit per file and enforcing automated linting and typechecking on every commit.
