# SkillHill — Competitive Coding, Typing & Skill-Based Contest Platform

SkillHill is a full-stack competitive programming, typing speed, and skill-based contest platform built as a Turborepo TypeScript monorepo with a unified Next.js App Router frontend, an Express modular monolith API, and an isolated sandboxed judge worker daemon.

---

## Architecture & Monorepo Structure

```text
apps/
  web/            Next.js 16 (App Router) + React 19 + Tailwind CSS unified player & admin web app
  api/            Express + TypeScript modular monolith REST API (MongoDB, Redis, JWT, RBAC)
  judge-worker/   Isolated code execution daemon consuming submission jobs via Redis
packages/
  contracts/      Shared TypeScript interfaces, Zod schemas, and domain contracts (@skillhill/contracts)
  ui/             Shared accessible Tailwind UI primitives (@skillhill/ui)
  config/         Shared TypeScript & tooling configurations (@skillhill/config)
docs/             Architecture, development, environment, security, and deployment guides
audit/            Technical audit and domain documentation
tests/            Cross-workspace integration and contract test suites
```

---

## Key Features

### Player Platform (`(site)` & `(auth)` Route Groups)
- **Coding Arena & Practice Library**: Browse algorithmic problems (`/problems`, `/problems/[slug]`), submit code across supported languages, and view execution verdicts.
- **Live & Virtual Contests**: Contest discovery, registration, real-time leaderboards, and contest problem workspaces (`/contests`, `/contests/[id]`, `/leaderboard`).
- **Study Plans**: Guided problem tracks and structured learning roadmaps (`/study-plans`, `/study-plans/[slug]`).
- **Typing Arena & Rewards**: Real-time typing speed and accuracy tests with WPM/accuracy tracking and reward milestones (`/typing-test`, `/prizes`).
- **Wallet & KYC**: ACID-backed wallet ledger and encrypted KYC verification workflows (`/wallet`, `/profile`), with payment deposits gated by `PAYMENT_ENABLED`.
- **Authentication & Profiles**: Cookie-isolated JWT auth with refresh rotation, password reset flows, Google & GitHub OAuth 2.0, custom avatar uploads, and public user profiles (`/login`, `/register`, `/dashboard`, `/profile/[username]`).

### Staff & Admin Console (`(admin)` Route Group)
- **Separate Staff Session Namespace**: Isolated `sh_admin_session` / `sh_admin_refresh` cookies and strict RBAC guards (`/admin/login`, `/admin`).
- **Operations Management**: Manage contests (`/admin/contests`), coding problems (`/admin/problems`), submissions (`/admin/submissions`), users (`/admin/users`), KYC reviews (`/admin/kyc`), typing rewards (`/admin/rewards`), and audit trails (`/admin/audit`).

### Security & Sandboxing
- **Decoupled Judge Execution**: Untrusted user code runs in `apps/judge-worker` outside the API process with resource limits and container isolation controls.
- **Hardened API Middleware**: Helmet headers, strict CORS allowlists, CSRF protection, distributed rate limiting, Zod environment & payload validation, and Pino log redaction.

---

## Technology Stack

- **Frontend**: Next.js 16, React 19, TypeScript 5.8, Tailwind CSS, Lucide Icons
- **Backend API**: Node.js (>= 20), Express, TypeScript, Mongoose (MongoDB 7), ioredis (Redis 7), Zod, Pino, Multer, Sharp, bcryptjs, jsonwebtoken
- **Testing & Tooling**: Vitest, Supertest, Turborepo, TSX
- **Infrastructure**: Docker & Docker Compose (`Dockerfile.api`, `Dockerfile.web`, `Dockerfile.worker`, `docker-compose.yml`)

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`
- **MongoDB 7+** (Replica Set recommended for wallet & rating ACID transactions) and **Redis 7+** (or Docker Compose)

### 1. Install Dependencies & Configure Environment

```bash
npm install
cp .env.example .env
```

Update `.env` with your local MongoDB, Redis, and cryptographic secrets (see [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md)). Never commit `.env` or `.env.production` files.

### 2. Run in Development

```bash
# Start all workspaces (web on :3000, api on :5000, judge-worker)
npm run dev

# Or run individual workspaces:
npm run dev --workspace=@skillhill/web
npm run dev --workspace=@skillhill/api
npm run dev --workspace=@skillhill/judge-worker
```

### 3. Provision an Administrator Account

```bash
npm run admin:provision -- --email=admin@skillhill.dev --username=admin
```

### 4. Build, Typecheck & Test

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

---

## Docker Deployment

Multi-container staging/production definitions are provided in `docker-compose.yml`:

```bash
cp .env.production.example .env.production
# Fill in strong production secrets in .env.production, then:
docker compose up -d --build
```

---

## Documentation

- [Architecture Specification](docs/ARCHITECTURE.md)
- [Local Development Guide](docs/DEVELOPMENT.md)
- [Environment Configuration](docs/ENVIRONMENT.md)
- [Security Architecture](docs/SECURITY.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Conventions](docs/CONVENTIONS.md)
