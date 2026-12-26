# SkillHill — Repository Inventory & Workspace Map

## 1. Directory Structure & Responsibilities

```
Skill-Hill-main/
├── .agents/                    # Custom AI agent skills, rules, and workflows
│   ├── rules/                  # Style & architecture constraints
│   └── skills/                 # 22 specialized agent skill definitions
├── apps/
│   ├── admin/                  # Next.js 16 (App Router) administrative operations dashboard
│   │   ├── src/app/admin/      # Admin routes: contests, problems, users, KYC, payments, languages, audit
│   │   ├── src/components/     # Admin shell, sidebar, table/form primitives
│   │   └── src/lib/api.ts      # Admin API client with auto-refresh & Web Locks
│   ├── api/                    # Express + TypeScript backend (REST, WebSockets, Docker Sandbox)
│   │   ├── src/config/         # Database, Redis, Razorpay, Swagger, Environment configurations
│   │   ├── src/jobs/           # Upstash Redis delayed job queue & contest auto-freeze worker
│   │   ├── src/middlewares/    # Rate limiters, request validator, error handler
│   │   ├── src/modules/        # 17 domain-driven feature modules
│   │   ├── src/scripts/        # Bootstrap admin, dev seed script, verification suites
│   │   ├── src/sockets/        # Socket.IO authenticated server & submission status emitter
│   │   ├── src/utils/          # Cryptography (AES-256-GCM), R2/Sharp uploads, Turnstile, email
│   │   ├── src/app.ts          # Express application setup, route mounting, Helmet/CORS
│   │   └── src/server.ts       # Server bootstrap, MongoDB connection, worker & socket startup
│   ├── gateway/                # Node.js reverse proxy gateway (port 3000)
│   │   └── server.js           # Reverse proxy routing / -> 3002, /admin -> 3001, /api -> 4000
│   └── web/                    # Next.js 16 (App Router) user-facing player platform
│       ├── src/app/(auth)/     # Login, registration, forgot-password routes
│       ├── src/app/(focus)/    # Distraction-free coding workspace (/contests/[id]/workspace, /problems/[slug])
│       ├── src/app/(site)/     # Public and authenticated pages with Navbar/Footer chrome
│       ├── src/components/     # Workspace CodeMirror, dialogs, status badges, watermelon-ui marketing
│       ├── src/hooks/          # useMe, useSubmissionSocket, custom query hooks
│       ├── src/lib/            # API client with auto-refresh, currency formatters, WhatsApp links
│       └── src/middleware.ts   # Next.js route gatekeeper redirecting logged-in users away from /login
├── packages/
│   ├── config/                 # Shared base configs (ESLint preset, Prettier, tsconfig.base.json)
│   ├── shared-types/           # Shared TypeScript interfaces, enums, domain model schemas
│   └── ui/                     # Shared UI library (Radix UI, Tailwind CSS, clsx, tailwind-merge)
├── plans/                      # Historical design specs, module plans, and phase definitions
├── screenshots/                # Marketing and platform visual reference images
├── AGENTS.md                   # DOX instruction hierarchy & local contracts
├── AI_rules.md                 # Binding system rules (paise money, 600-line limits, security)
├── design.md                   # Strict design system tokens, typography, radii, spacing, feedback states
├── package.json                # Root NPM workspace configuration & Turborepo pipelines
├── README.md                   # Project overview, quick start, unified URL map
├── SETUP_GUIDE.md              # Comprehensive local dev & production deployment guide
└── turbo.json                  # Turborepo task graph (build, dev, lint, typecheck, test)
```

---

## 2. Package & Workspace Inventory

| Name | Workspace Path | Role | Private | Entry Point |
| :--- | :--- | :--- | :--- | :--- |
| `skill-contest-platform` | `/` | Root orchestrator | Yes | `turbo.json` |
| `@skillcontest/api` | `apps/api` | Backend REST & Judge | Yes | `src/server.ts` |
| `@skillcontest/web` | `apps/web` | Player Next.js app | Yes | `src/app/layout.tsx` |
| `@skillcontest/admin` | `apps/admin` | Staff Next.js app | Yes | `src/app/layout.tsx` |
| `@skillcontest/gateway` | `apps/gateway` | Reverse proxy | Yes | `server.js` |
| `@skillcontest/shared-types`| `packages/shared-types` | Types & Interfaces | Yes | `src/index.ts` |
| `@skillcontest/ui` | `packages/ui` | Component Primitives| Yes | `src/index.ts` |
| `@skillcontest/config` | `packages/config` | Tooling Presets | Yes | `eslint-preset.mjs` |

---

## 3. Application Entry Points & Startup Flow

```mermaid
flowchart TD
    User([Browser Client]) -->|HTTP Port 3000| Gateway[apps/gateway/server.js]
    
    Gateway -->|/api/* -> strip /api| API[apps/api/src/server.ts :4000]
    Gateway -->|/socket.io/*| API
    Gateway -->|/_admin_next/* or /admin*| AdminApp[apps/admin Next.js :3001]
    Gateway -->|/* default| WebApp[apps/web Next.js :3002]

    subgraph "Backend API Startup (server.ts)"
        ValidateEnv[1. validateEnv] --> ConnectMongo[2. connectMongo]
        ConnectMongo --> SeedLanguages[3. seedDefaultLanguages]
        SeedLanguages --> ConnectRedis[4. connectRedis non-blocking]
        ConnectRedis --> CreateApp[5. createApp Express]
        CreateApp --> StartContestWorker[6. startContestWorker]
        StartContestWorker --> StartJudgeWorker[7. startJudgeWorker]
        StartJudgeWorker --> ListenHTTP[8. app.listen PORT 4000]
        ListenHTTP --> InitSockets[9. initSocketServer]
    end
```

---

## 4. Dependencies Between Packages

- **`apps/api`** depends on:
  - `@skillcontest/shared-types` (domain schemas & enums)
  - `@skillcontest/config` (linting & tsconfig base)
- **`apps/web`** depends on:
  - `@skillcontest/shared-types`
  - `@skillcontest/ui` (`cn` utility)
  - `@skillcontest/config`
- **`apps/admin`** depends on:
  - `@skillcontest/shared-types`
  - `@skillcontest/ui`
  - `@skillcontest/config`
- **`packages/ui`** depends on:
  - `@skillcontest/config`
- **`apps/gateway`** is standalone (zero production dependencies, uses standard Node.js `http` and `net` modules).

---

## 5. Verified Development & Verification Commands

| Command | Working Directory | Action | Notes |
| :--- | :--- | :--- | :--- |
| `npm run dev` | Root | Starts all apps via Turbo | Gateway :3000, Web :3002, Admin :3001, API :4000 |
| `npm run build` | Root | Compiles all packages | Uses Turbo build pipeline |
| `npm run typecheck` | Root | Runs `tsc --noEmit` across all workspaces | Fails on `@skillcontest/admin` due to unlinked `@skillcontest/ui` |
| `npm run lint` | Root | Runs `eslint` | Fails due to unlinked `@skillcontest/config` in root |
| `npm test` | Root / `apps/api` | Runs Vitest test suite | 57 files pass (484 tests); 12 files fail on unlinked types |
| `npm run bootstrap:admin` | Root / `apps/api` | Elevates or creates admin user | CLI: `npm run bootstrap:admin -- admin@skillhill.dev <password>` |
