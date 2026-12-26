# SkillHill — Data Model & Database Architecture

This document catalogs all MongoDB collections, Mongoose schemas, relationships, indexes, sensitive data encryption, and lifecycle ownership rules.

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    User ||--o| Wallet : "owns (1:1)"
    User ||--o{ Participation : "joins"
    User ||--o{ Submission : "submits"
    User ||--o{ WalletTransaction : "has entries"
    User ||--o{ Payment : "initiates"
    User ||--o{ Prize : "awarded"
    
    Contest ||--o{ Problem : "contains (1:N)"
    Contest ||--o{ Participation : "registers"
    Contest ||--o{ Prize : "distributes"
    
    Problem ||--o{ Submission : "receives"
```

---

## 2. Collection Schemas & Field Definitions

### 1. `users` (`User`)
- **Primary Model**: `apps/api/src/modules/auth/auth.schema.ts`
- **Key Fields**:
  - `_id`: `ObjectId`
  - `firstName`: `String` (required, 1–50 chars)
  - `lastName`: `String` (required, 1–50 chars)
  - `email`: `String` (required, unique, indexed, lowercase)
  - `password`: `String` (select: false, bcrypt hashed)
  - `role`: `enum ["user", "admin", "creator"]` (default: `"user"`)
  - `accountStatus`: `enum ["active", "inactive", "flagged", "banned"]` (default: `"active"`)
  - `authProvider`: `enum ["email", "google", "github"]` (default: `"email"`)
  - `googleId`: `String` (sparse index)
  - `githubId`: `String` (sparse index)
  - `avatarUrl`: `String` (Cloudflare R2 public URL)
  - `isEmailVerified`, `isPhoneVerified`: `Boolean` (default: `false`)
  - `panNumberEncrypted`: `String` (select: false, AES-256-GCM)
  - `bankAccountNumberEncrypted`: `String` (select: false, AES-256-GCM)
  - `ifscCodeEncrypted`: `String` (select: false, AES-256-GCM)
  - `upiIdEncrypted`: `String` (select: false, AES-256-GCM)
  - `panVerified`: `Boolean` (default: `false`)
  - `kycStatus`: `enum ["pending", "verified", "rejected"]` (default: `"pending"`)
  - `razorpayContactId`, `razorpayFundAccountId`, `razorpayFundAccountUpi`: `String`
  - `walletBalance`: `Number` (default: 0) — ⚠️ *Redundant dead field; never updated*
  - `refreshTokens`: `[String]` (select: false, capped at 10)
  - `lastLoginAt`, `deletedAt`: `Date`
- **Indexes**:
  - `{ email: 1, accountStatus: 1 }`
  - `{ role: 1 }`
  - `{ deletedAt: 1 }`
  - `{ createdAt: -1 }`

---

### 2. `wallets` (`Wallet`)
- **Primary Model**: `apps/api/src/modules/wallet/wallet.model.ts`
- **Purpose**: Authoritative single source of truth for user funds.
- **Key Fields**:
  - `userId`: `ObjectId` (ref: "User", unique, indexed)
  - `balance`: `Number` (integer in paise, min: 0, default: 0)
  - `locked`: `Number` (integer in paise, min: 0, default: 0)
  - `totalDeposited`: `Number` (lifetime deposits, paise, default: 0)
  - `totalWithdrawn`: `Number` (lifetime payouts, paise, default: 0)
  - `totalWon`: `Number` (lifetime prizes, paise, default: 0)
  - `totalSpentOnFees`: `Number` (lifetime contest entry fees, paise, default: 0)
  - `status`: `enum ["active", "frozen"]` (default: `"active"`)
- **Indexes**:
  - `{ userId: 1 }` (unique)
  - `{ status: 1 }`

---

### 3. `wallet_transactions` (`WalletTransaction`)
- **Primary Model**: `apps/api/src/modules/wallet/transaction.model.ts`
- **Purpose**: Append-only immutable financial audit ledger.
- **Key Fields**:
  - `userId`: `ObjectId` (ref: "User", indexed)
  - `type`: `enum ["deposit", "contest_fee", "prize", "refund", "withdrawal"]`
  - `amount`: `Number` (paise, positive integer)
  - `balanceBefore`: `Number` (paise)
  - `balanceAfter`: `Number` (paise)
  - `referenceType`: `enum ["payment", "contest", "prize", "withdrawal"]`
  - `referenceId`: `String` (Razorpay payment ID, contest ID, etc.)
  - `description`: `String` (human-readable note)
  - `status`: `enum ["completed", "pending", "failed"]` (default: `"completed"`)
- **Indexes**:
  - `{ userId: 1, createdAt: -1 }`
  - `{ userId: 1, type: 1, referenceId: 1 }` (unique sparse — enforces idempotency)
  - `{ referenceType: 1, referenceId: 1 }`

---

### 4. `contests` (`Contest`)
- **Primary Model**: `apps/api/src/modules/contest/contest.model.ts`
- **Key Fields**:
  - `title`: `String` (required, 3–200 chars)
  - `slug`: `String` (required, unique, indexed)
  - `description`: `String`
  - `problemIds`: `[ObjectId]` (ref: "Problem")
  - `startTime`: `Date` (required)
  - `endTime`: `Date` (required)
  - `type`: `enum ["free", "paid"]` (default: `"paid"`)
  - `problemType`: `enum ["coding", "mcq", "mixed"]`
  - `entryFee`: `Number` (paise; strictly 0 if type === "free")
  - `prizePool`: `Number` (paise, integer)
  - `maxParticipants`: `Number` (null = unlimited)
  - `status`: `enum ["draft", "active", "frozen", "settled", "cancelled"]`
  - `rules`: `String`
  - `createdBy`: `ObjectId` (ref: "User")
- **Indexes**:
  - `{ slug: 1 }` (unique)
  - `{ status: 1, startTime: 1, endTime: 1 }`
  - `{ status: 1, type: 1 }`
  - `{ createdAt: -1 }`

---

### 5. `participations` (`Participation`)
- **Primary Model**: `apps/api/src/modules/contest/participation.model.ts`
- **Key Fields**:
  - `userId`: `ObjectId` (ref: "User", required)
  - `contestId`: `ObjectId` (ref: "Contest", required)
  - `joinedAt`: `Date` (default: `now`)
  - `startedAt`: `Date` (null until contest entered)
  - `submittedAt`: `Date` (timestamp of best submission, tie-breaker)
  - `totalScore`: `Number` (integer, default: 0)
  - `rank`: `Number` (calculated during settlement)
  - `status`: `enum ["registered", "started", "completed", "timedout"]`
- **Indexes**:
  - `{ userId: 1, contestId: 1 }` (unique — prevents duplicate entry)
  - `{ contestId: 1, totalScore: -1, submittedAt: 1 }` (powers leaderboard query)

---

### 6. `problems` (`Problem`)
- **Primary Model**: `apps/api/src/modules/problem/problem.model.ts`
- **Key Fields**:
  - `contestId`: `ObjectId` (ref: "Contest", required)
  - `title`: `String` (3–300 chars)
  - `slug`: `String` (required)
  - `description`: `String` (markdown text)
  - `imageUrls`: `[String]` (Cloudflare R2 links)
  - `type`: `enum ["coding", "mcq"]`
  - `difficulty`: `enum ["easy", "medium", "hard"]`
  - `points`: `Number` (positive integer)
  - `order`: `Number` (display sequence)
  - `timeLimit`: `Number` (ms, coding only, default: 2000)
  - `memoryLimit`: `Number` (MB, coding only, default: 256)
  - `languageSupport`: `[String]` (keys referencing `languages` collection)
  - `solutionTemplate`: `Map<String, String>` (starter code per language)
  - `testCases`: Subdocument array `[{ input, expectedOutput, isPublic, order, description }]`
  - `options`: `[String]` (MCQ choices)
  - `correctAnswer`: `Number` (0-based index, stripped from public responses)
  - `status`: `enum ["draft", "published"]`
- **Indexes**:
  - `{ contestId: 1, slug: 1 }` (unique)
  - `{ contestId: 1, order: 1 }`
  - `{ status: 1, difficulty: 1, type: 1 }`

---

### 7. `submissions` (`Submission`)
- **Primary Model**: `apps/api/src/modules/submission/submission.model.ts`
- **Key Fields**:
  - `userId`: `ObjectId` (ref: "User", required)
  - `contestId`: `ObjectId` (ref: "Contest", required)
  - `problemId`: `ObjectId` (ref: "Problem", required)
  - `language`: `String` (null for MCQ)
  - `code`: `String` (source code or selected MCQ option index)
  - `mode`: `enum ["run", "submit"]` ("run" tests public cases only)
  - `status`: `enum ["pending", "running", "accepted", "rejected", "error", "timeout"]`
  - `testResults`: `[{ testCaseId, passed, executionTime, output, expectedOutput }]` (public cases only)
  - `publicPassed`, `publicTotal`, `hiddenPassed`, `hiddenTotal`: `Number`
  - `totalScore`: `Number`
  - `executionTime`: `Number` (max ms across test cases)
  - `memoryUsed`: `Number` (max KB across test cases)
  - `compilerOutput`: `String`
  - `submittedAt`, `judgedAt`: `Date`
- **Indexes**:
  - `{ contestId: 1, problemId: 1, userId: 1, createdAt: -1 }`
  - `{ userId: 1, createdAt: -1 }`
  - `{ status: 1 }`

---

### 8. `payments` (`Payment`)
- **Primary Model**: `apps/api/src/modules/payment/payment.model.ts`
- **Key Fields**:
  - `userId`: `ObjectId` (ref: "User", required)
  - `contestId`: `ObjectId` (ref: "Contest", optional metadata)
  - `purpose`: `enum ["deposit", "contest"]`
  - `amount`: `Number` (paise integer)
  - `currency`: `String` (default: `"INR"`)
  - `status`: `enum ["created", "attempted", "paid", "failed", "refunded"]`
  - `idempotencyKey`: `String` (unique)
  - `razorpayOrderId`, `razorpayPaymentId`, `refundId`: `String`
  - `receipt`: `String`
  - `failureReason`: `String`
  - `paidAt`, `refundedAt`: `Date`
- **Indexes**:
  - `{ idempotencyKey: 1 }` (unique)
  - `{ razorpayOrderId: 1 }` (unique sparse)
  - `{ razorpayPaymentId: 1 }` (unique sparse)
  - `{ userId: 1, createdAt: -1 }`

---

### 9. `prizes` (`Prize`)
- **Primary Model**: `apps/api/src/modules/prize/prize.model.ts`
- **Key Fields**:
  - `contestId`: `ObjectId` (ref: "Contest", required)
  - `userId`: `ObjectId` (ref: "User", required)
  - `rank`: `Number` (1–10)
  - `prizeAmount`: `Number` (paise integer)
  - `status`: `enum ["pending", "credited", "failed"]`
  - `failureReason`: `String`
  - `creditedAt`: `Date`
- **Indexes**:
  - `{ contestId: 1, userId: 1 }` (unique — one prize per user per contest)
  - `{ contestId: 1, rank: 1 }`
  - `{ userId: 1, createdAt: -1 }`

---

### 10. `languages` (`Language`)
- **Primary Model**: `apps/api/src/modules/language/language.model.ts`
- **Key Fields**: `key` (unique slug, e.g. "python"), `name`, `version`, `extension`, `compileCommand`, `runCommand`, `dockerImage`, `enabled`, `order`.
- **Default Seeded**: JavaScript (Node 20), TypeScript (Node 20), Python (Python 3.12), C++ (GCC 13), Java (OpenJDK 21).

---

### 11. Marketing CMS Collections
- **`site_logos` (`SiteLogo`)**: Singleton key `"primary"`, `logoUrl`, `altText`, `tagline`.
- **`why_choose_us` (`WhyChooseUsItem`)**: `title`, `description`, `icon`, `order`, `active`.
- **`banners` (`Banner`)**: `title`, `subtitle`, `imageUrl`, `ctaText`, `ctaLink`, `order`, `active`.
- **`faqs` (`Faq`)**: `question`, `answer`, `category`, `order`, `active`.
- **`audit_logs` (`AuditLog`)**: `actorId`, `actorRole`, `action`, `resource`, `resourceId`, `details`, `ip`.
