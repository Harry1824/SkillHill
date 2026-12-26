# SkillHill — Local Development Guide

## 1. Prerequisites

Before setting up SkillHill locally, ensure you have the following runtimes installed:

- **Node.js**: `v20.0.0` or higher (verified on Node `v24.14.0`)
- **NPM**: `v10.0.0` or higher (verified on npm `11.9.0`)
- **Docker Engine** (Optional in Stage A; required in Stage D for container sandboxing)
- **MongoDB & Redis** (Optional in Stage A; mock/stub fallbacks available)

---

## 2. Quick Setup

```powershell
# 1. Install dependencies across all workspaces
npm install

# 2. Verify all TypeScript types across packages
npm run typecheck

# 3. Run unit and smoke test suites
npm run test

# 4. Build all packages and applications
npm run build
```

---

## 3. Running Applications in Development

The project uses **Turborepo** to orchestrate workspace development servers:

```powershell
# Start all applications concurrently
npm run dev

# Or start individual applications directly:
npm run dev --workspace=@skillhill/web           # Starts Next.js on http://localhost:3000
npm run dev --workspace=@skillhill/api           # Starts Express API on http://localhost:5000
npm run dev --workspace=@skillhill/judge-worker  # Starts Judge Worker daemon
```

---

## 4. Key Endpoints

| Service | Address | Description |
| :--- | :--- | :--- |
| **Player Web App** | `http://localhost:3000` | Landing, Contests, Arena, Profile, Wallet |
| **Staff Console** | `http://localhost:3000/admin` | Administrative dashboard & contest management |
| **API Root** | `http://localhost:5000` | Express REST API server |
| **API Health Check** | `http://localhost:5000/health` | Uptime, system memory, and environment report |
| **API Sub-Health** | `http://localhost:5000/api/health` | Sub-router health status verification |

---

## 5. Verification Commands

| Command | Target | Purpose |
| :--- | :--- | :--- |
| `npm run typecheck` | Monorepo | Compiles all TypeScript files with `tsc --noEmit` |
| `npm run test` | Monorepo | Runs Vitest suites across API, contracts, and workers |
| `npm run build` | Monorepo | Generates production builds via Turbo task pipeline |
| `npm run clean` | Monorepo | Cleans cache and build output directories |
