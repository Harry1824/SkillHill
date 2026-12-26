# SkillHill — Open Questions & Unverified Environmental Items

## Executive Overview

In compliance with the **CRITICAL RULE: AUDIT ONLY — DO NOT MODIFY THE APPLICATION**, all dynamic checks performed during this audit were strictly safe and non-destructive.

Certain features, third-party integrations, and environment-dependent behaviors could not be verified dynamically without valid production credentials, external service connectivity, or privileged container daemons.

This document inventories every unverified area, explains why it could not be tested, and specifies the required verification procedure when access is provided.

---

## 1. Unverified Areas & Environmental Constraints

### 1.1. Live Docker Sandbox Execution on Windows Host
- **Status**: **Unverified at runtime** (Code verified statically; unit tests mock the runner).
- **Reason**:
  - The local development machine is running Windows 11.
  - In `apps/api/src/modules/judge/docker-sandbox.service.ts`, Docker is invoked via `child_process.spawn("docker", args)`.
  - On Windows, the Docker Desktop daemon may communicate over a named pipe (`//./pipe/docker_engine`) rather than the standard Linux Unix socket (`/var/run/docker.sock`), and container images (`judge-sandbox:latest`, `python:3.11-slim`, `gcc:13`, `openjdk:17`) were not pre-pulled in the local Docker engine.
- **Concern**:
  - Potential path translation issues with temporary volume mounts (`C:\Users\...` vs Linux container paths) when mounting files into ephemeral containers on Windows hosts.
- **Verification Plan**:
  1. Pull sandbox base images: `docker pull python:3.11-alpine gcc:13-alpine`.
  2. Run sample execution script:
     ```bash
     docker run --rm --network none --memory 256m --cpus 1.0 python:3.11-alpine python3 -c "print('sandbox ok')"
     ```
  3. Verify that container exit codes, memory metrics, and time limits match the service parser.

---

### 1.2. Razorpay Payment Gateway & RazorpayX Payout Settlement
- **Status**: **Unverified at runtime** (Mocked in test environment; real credentials missing).
- **Reason**:
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are set to placeholder values (`rzp_test_placeholder`) in `.env.example`.
  - Real Razorpay API calls and bank payout transfers via RazorpayX require valid bank credentials, active test-mode API keys, and registered webhook signatures.
- **Concern**:
  - Payout API schema differences: Verify whether RazorpayX test payout accounts require specific IFSC/fund-account validation payloads.
  - Webhook delivery latency and signature validation accuracy under load.
- **Verification Plan**:
  1. Obtain test credentials from the Razorpay Dashboard.
  2. Simulate checkout flow using Razorpay Standard Checkout SDK.
  3. Use ngrok or local webhook proxy to forward `order.paid` events and assert wallet balance updates.
  4. Initiate test withdrawal to verify RazorpayX payout creation.

---

### 1.3. Upstash Redis Cloud Latency vs. Local Redis
- **Status**: **Architecture Discrepancy** (Partially verified via mock).
- **Reason**:
  - The codebase contains two different Redis connection models:
    1. Standard `ioredis` client connecting to `REDIS_URL`.
    2. `@upstash/redis` REST client connecting over HTTPS to `UPSTASH_REDIS_REST_URL`.
  - The queue implementation in `apps/api/src/modules/judge/submission-queue.service.ts` uses Upstash REST polling (`rpush` / `lpop`) over HTTP.
- **Concern**:
  - HTTP-based polling to cloud Upstash Redis introduces 50–150ms of network overhead per submission compared to native TCP Redis connections, which may cause latency spikes in real-time contest judging.
- **Verification Plan**:
  1. Benchmark submission queue throughput using native TCP Redis (`redis:7.0-alpine`) vs Upstash REST.
  2. Adopt BullMQ over native Redis for the rebuild.

---

### 1.4. SMTP Email Delivery & WhatsApp Notification Service
- **Status**: **Unverified at runtime**.
- **Reason**:
  - `SMTP_USER`, `SMTP_PASS`, and WhatsApp API provider credentials are not provisioned in the local environment.
  - Transactional email sending (welcome emails, password resets, withdrawal notifications) is wrapped in try/catch blocks and logged to console when SMTP fails.
- **Verification Plan**:
  1. Configure Mailpit or Ethereal Email for local SMTP testing.
  2. Trigger password reset workflow and assert email receipt with valid reset token link.

---

### 1.5. Cloudflare Turnstile CAPTCHA Verification
- **Status**: **Bypassed in development**.
- **Reason**:
  - `apps/web` includes Turnstile widget on registration and login.
  - In development mode (`NODE_ENV !== 'production'`), the API bypasses Turnstile validation if `turnstileToken === 'mock-token'` or if `TURNSTILE_SECRET_KEY` is undefined.
- **Verification Plan**:
  1. Configure Cloudflare Turnstile test keys (`1x00000000000000000000AA` for always pass).
  2. Verify that the production server rejects submissions when the token is missing or invalid.

---

## 2. Summary of Environmental Dependencies

| Service / Dependency | Required Environment Variable | Fallback in Current Code | Rebuild Recommendation |
|----------------------|--------------------------------|--------------------------|------------------------|
| **MongoDB** | `MONGODB_URI` | None (Connection fails, app exits) | Standalone local container or Atlas cluster |
| **Redis** | `REDIS_URL`, `UPSTASH_REDIS_REST_URL` | Rate limiter throws 429; queue stalls | Use local Redis 7.0 container with BullMQ |
| **Docker Engine** | Host Docker daemon | Returns execution error | Dedicated Judge Worker daemon |
| **Razorpay** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Throws error on deposit initiation | Use Razorpay Test Mode keys |
| **SMTP Mailer** | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` | Logs warning; skips email dispatch | Use Mailpit container for local dev |
| **Cloudflare Turnstile** | `TURNSTILE_SECRET_KEY` | Bypassed if empty in non-prod | Enforce via Zod config schema in prod |
