# SkillHill — Current System Architecture & Data Flow

This document maps the actual architecture implemented in the repository, contrasting real data flows against the historical planning documents in `plans/`.

---

## 1. Implemented System Architecture

```mermaid
flowchart TD
    Client[Browser / User Device] -->|Port 3000| Gateway[Node.js Gateway :3000]

    subgraph "Routing Gateway Layer (apps/gateway)"
        Gateway -->|/_admin_next/* or /admin*| AdminApp[Next.js 16 Admin :3001]
        Gateway -->|/api/* (strip /api)| API[Express Backend :4000]
        Gateway -->|/socket.io/*| API
        Gateway -->|/* default| WebApp[Next.js 16 Web :3002]
    end

    subgraph "Backend Core Layer (apps/api)"
        API --> Middleware[Auth, RateLimiter, Validation]
        Middleware --> Controllers[Route Handlers]
        Controllers --> Services[Domain Services]
        
        Services --> DB[(MongoDB Database)]
        Services --> Upstash[(Upstash Redis REST)]
        
        Services --> JobQueuePoller[JobQueue Poller / Contest Worker]
        Services --> JudgeQueuePoller[Judge Queue / Worker]
        
        JudgeQueuePoller --> DockerEngine[Docker Daemon / Dockerode]
        DockerEngine --> SandboxContainer[Isolated Container: Node/Python/GCC/Java]
        
        Services --> Sockets[Socket.IO Server]
        Sockets -.->|Status Events| Client
    end

    subgraph "External Third-Party Services"
        Services --> RazorpayAPI[Razorpay / RazorpayX API]
        Services --> CloudflareR2[Cloudflare R2 Object Storage]
        Services --> Turnstile[Cloudflare Turnstile Verify]
        Services --> SMTP[Google Gmail SMTP]
        RazorpayAPI -.->|HMAC Webhook| Controllers
    end
```

---

## 2. Key User Journeys & End-to-End Data Flows

### Journey 1: User Authentication & Token Refresh

```mermaid
sequenceDiagram
    autonumber
    actor User as Browser (apps/web)
    participant GW as Gateway (:3000)
    participant API as Backend (:4000)
    participant Redis as Upstash Redis
    participant DB as MongoDB (User)

    User->>GW: POST /api/auth/login { email, password, turnstileToken }
    GW->>API: POST /auth/login
    API->>API: Verify Turnstile (dev bypass if non-prod)
    API->>DB: User.findOne({ email }).select("+password +refreshTokens")
    API->>API: bcrypt.compare(password, hash)
    API->>API: generateAccessToken (15m) & generateRefreshToken (7d)
    API->>Redis: SET refresh:{userId}:{token} (7d TTL)
    API->>DB: User.updateOne({ $push: { refreshTokens: token } })
    API-->>GW: Set-Cookie: accessToken (HttpOnly), refreshToken (HttpOnly)
    GW-->>User: 200 OK { user, expiresIn }

    Note over User, API: When Access Token Expires (15m)
    User->>GW: Any API call -> 401 Unauthorized
    User->>User: Acquire Web Locks lock ("skillhill:refresh-lock")
    User->>GW: POST /api/auth/refresh
    GW->>API: POST /auth/refresh (sends refreshToken cookie)
    API->>API: verifyRefreshToken(token)
    API->>Redis: Check if token revoked
    API->>Redis: DEL old refresh token
    API->>API: Generate new token pair (Rotation)
    API->>Redis: SET new refresh token
    API->>DB: Replace old refresh token with new
    API-->>User: Set-Cookie: new accessToken, new refreshToken
    User->>GW: Retry original failed request
```

---

### Journey 2: Contest Participation & Fee Deduction

```mermaid
sequenceDiagram
    autonumber
    actor User as Player
    participant Web as Web Client
    participant API as Backend API
    participant DB as MongoDB

    User->>Web: Click "Join Contest"
    Web->>API: POST /api/contests/:id/join { turnstileToken }
    API->>API: Verify Turnstile
    API->>DB: Contest.findById(id)
    API->>API: Assert status === "active" & now < endTime
    API->>DB: Participation.findOne({ userId, contestId }) (Check not already joined)
    API->>DB: Participation.countDocuments({ contestId }) (Check not full)
    
    alt Paid Contest (entryFee > 0)
        API->>DB: Wallet.findOneAndUpdate({ userId, status: "active", balance: { $gte: fee } }, { $inc: { balance: -fee, totalSpentOnFees: fee } })
        API->>DB: WalletTransaction.create({ type: "contest_fee", amount: fee, status: "completed" })
    end

    API->>DB: Participation.create({ userId, contestId, status: "registered" })
    
    alt Participation Insert Fails (Race / E11000)
        API->>DB: Rollback fee: Wallet.updateOne({ $inc: { balance: fee, totalSpentOnFees: -fee } })
        API-->>Web: 409 Conflict "Already joined"
    end

    API-->>Web: 201 Created (Participation doc)
```

---

### Journey 3: Code Submission & Real-Time Judging

```mermaid
sequenceDiagram
    autonumber
    actor User as Player
    participant Web as Workspace
    participant API as Backend API
    participant Queue as Upstash Redis Queue
    participant Worker as Judge Worker
    participant Docker as Docker Daemon
    participant Socket as Socket.IO

    User->>Web: Click "Submit Code"
    Web->>API: POST /api/contests/:id/submissions { problemId, language, code, mode: "submit" }
    API->>DB: Validate contest active & user joined
    API->>DB: Submission.create({ status: "pending" })
    API->>Queue: judgeQueue.add("evaluate", { submissionId })
    API->>Socket: emitSubmissionQueued(userId, submissionId)
    Socket-->>Web: Event "submission:queued"
    API-->>Web: 201 Created { submissionId, status: "pending" }

    Queue->>Worker: Poll next submission
    Worker->>Socket: emitSubmissionRunning(userId, submissionId)
    Socket-->>Web: Event "submission:running"
    
    Worker->>DB: Fetch Problem (including hidden test cases) & Language Config
    Worker->>Docker: Create container (UID 1000, ro-rootfs, Network: none, 256MB RAM)
    Worker->>Docker: Run code against each testcase with stdin/stdout piping
    Docker-->>Worker: RunResult (stdout, stderr, exitCode, timeMs, memoryBytes)
    
    Worker->>API: Compare actual stdout against expectedOutput
    Worker->>DB: Update Submission ({ status: "accepted"|"rejected", score, results })
    Worker->>DB: Update Participation ({ totalScore, submittedAt })
    Worker->>Socket: emitSubmissionCompleted(userId, publicResult)
    Socket-->>Web: Event "submission:completed" (Results Panel displays verdict)
```

---

## 3. Discrepancies: Plan vs. Actual Implementation

| Architectural Component | Documented Intent (`plans/`) | Actual Implemented Reality |
| :--- | :--- | :--- |
| **Authentication Provider** | Clerk (`@clerk/nextjs`) | Custom JWT in HttpOnly cookies, bcrypt, Redis revocation, Google/GitHub OAuth |
| **System Monitoring** | OpenTelemetry (`@opentelemetry/api`) | Pino logger only; no distributed tracing or OpenTelemetry agents |
| **Background Queue** | BullMQ with Redis streams / worker | Custom Upstash Redis REST polling queue (`JobQueue`) with direct fallback |
| **Leaderboard Storage** | Redis Sorted Set (`ZINCRBY`) | MongoDB aggregation / queries (`totalScore` desc, `submittedAt` asc) |
| **Frontend Framework Rules**| `proxy.ts` (Next.js 16 convention) | Standard Next.js `middleware.ts` redirecting `/login` when token cookie exists |
| **Admin Panel Isolation** | Separate app with independent domain | Hosted on port 3001, reverse-proxied by gateway to port 3000 sharing cookies |
| **Next.js Caching** | `"use cache"` and `unstable_cache` | Standard React Query client caching; Next.js server caching unused |
| **Code Judge Deployment** | Separate isolated microservice | In-process worker thread within `apps/api` calling Dockerode directly |
| **Payout Reconciliation** | Webhook listener for `payout.processed` | Not implemented; transactions marked `completed` upon dispatch to RazorpayX |
