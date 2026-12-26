# SkillHill — Product Implementation Checklist

This checklist maps each user-facing and administrative feature to its rebuilt route/component, API endpoint, MongoDB models, authorization rules, and end-to-end completion criteria.

---

## 1. Accounts & Profiles

| Feature | Rebuilt Route / Component | Required API Endpoint | MongoDB Models & Queries | Authorization | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **User Registration** | `apps/web/src/app/(auth)/register/page.tsx` | `POST /api/auth/register` | `User.findOne({ email })`, `User.create` | Public (Unauthenticated) | Implemented & Verified |
| **User Sign-In** | `apps/web/src/app/(auth)/login/page.tsx` | `POST /api/auth/login` | `User.findOne({ email })`, `SessionFamily.create`, `RefreshToken.create` | Public (Unauthenticated) | Implemented & Verified |
| **Token Refresh** | Background (`apiClient` / WebLock) | `POST /api/auth/refresh` | `RefreshToken.findOne`, `SessionFamily.findOne`, Atomic single-use rotation | Cookie / Bearer Refresh Token | Implemented & Verified |
| **User Sign-Out** | Navbar / Profile Sign-out | `POST /api/auth/logout` | `SessionFamily.updateOne({ revokedAt })` | Authenticated Player | Implemented & Verified |
| **Current User Profile** | `/profile`, `/dashboard` | `GET /api/auth/me` | `User.findById(userId)` | Authenticated Player | Implemented & Verified |
| **Profile Settings Update** | `/profile?tab=settings` | `PUT /api/auth/profile` | `User.findByIdAndUpdate(userId, ...)` | Authenticated Player | Incomplete |
| **Player KYC Submission** | `/profile?tab=settings` | `POST /api/kyc` | `UserKyc.findOneAndUpdate({ userId })`, AES-256 | Authenticated + Unrestricted | Implemented & Verified |
| **Player KYC Status** | `/profile?tab=settings` | `GET /api/kyc/me` | `UserKyc.findOne({ userId })` | Authenticated Player | Implemented & Verified |

---

## 2. Problems & Submissions

| Feature | Rebuilt Route / Component | Required API Endpoint | MongoDB Models & Queries | Authorization | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Problem Catalog** | `apps/web/src/app/(site)/problems/page.tsx` | `GET /api/problems` | `Problem.find({ isPublished: true })` with tags, difficulty filter, pagination | Public | Incomplete |
| **Problem Detail View** | `apps/web/src/app/(site)/problems/[slug]/page.tsx` | `GET /api/problems/:slug` | `Problem.findOne({ slug, isPublished: true })` (hides secret test cases) | Public | Incomplete |
| **Run Code (Sample Tests)** | `/problems/[slug]` | `POST /api/submissions/run` | Execute code against sample test cases in sandbox | Authenticated Player | Absent |
| **Submit Solution** | `/problems/[slug]` | `POST /api/submissions` | `Submission.create({ status: "queued" })`, dispatch to Judge Queue | Authenticated Player | Absent |
| **Submission Status / Result** | `/problems/[slug]` & Results Panel | `GET /api/submissions/:id` | `Submission.findById(id)` | Authenticated Player (Owner) | Absent |
| **Problem Submission History** | `/problems/[slug]` History Tab | `GET /api/submissions/problem/:problemId` | `Submission.find({ userId, problemId }).sort({ createdAt: -1 })` | Authenticated Player | Absent |

---

## 3. Judge Worker & Execution

| Feature | Component / Service | Implementation Mechanism | Limits & Sandboxing | Verification Criteria | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Execution Sandbox** | `apps/judge-worker` & Runner Service | Isolated subprocess in ephemeral directory | No secrets in env, max 2s CPU, 256MB RAM cap | Runs Python, JS, TS, Java | Incomplete |
| **Test Case Evaluation** | Worker Test Evaluator | Evaluates trimmed stdout vs expectedOutput per testcase | Sample & Hidden testcases processed | Verdict matches output | Incomplete |
| **Verdict Engine** | Queue Worker | Updates `Submission` document with verdict & timing | Accepted, WA, TLE, CE, RE | Real execution verified with tests | Incomplete |

---

## 4. Contests, Leaderboards & Winners

| Feature | Rebuilt Route / Component | Required API Endpoint | MongoDB Models & Queries | Authorization | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Contest Catalog** | `apps/web/src/app/(site)/contests/page.tsx` | `GET /api/contests` | `Contest.find({ status })` | Public | Incomplete |
| **Contest Details** | `apps/web/src/app/(site)/contests/[id]/page.tsx` | `GET /api/contests/:id` | `Contest.findById(id)` | Public | Incomplete |
| **Contest Registration** | `/contests/[id]` -> Join Dialog | `POST /api/contests/:id/register` | `Contest.findByIdAndUpdate` ($addToSet registeredUserIds) | Authenticated Player | Incomplete |
| **Contest Workspace** | `apps/web/src/app/(focus)/contests/[id]/workspace/page.tsx` | `GET /api/contests/:id/problems` | Validates registration, returns contest problem set | Authenticated & Registered | Incomplete |
| **Contest Standings** | `/contests/[id]` | `GET /api/contests/:id/leaderboard` | Aggregates accepted submissions, score & penalty | Public | Incomplete |
| **Winners Feed** | `/prizes`, `/` Marquee | `GET /api/prizes/recent` | Recent settled contest winners | Public | Incomplete |

---

## 5. Administrative Dashboard

| Feature | Rebuilt Route / Component | Required API Endpoint | MongoDB Models & Queries | Authorization | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Admin Stats** | `apps/web/src/app/(admin)/admin/page.tsx` | `GET /api/admin/stats` | Counts of Users, Problems, Submissions, Contests | Authenticated Admin | Incomplete |
| **Problem CRUD** | Admin Problem Management | `GET/POST/PUT/DELETE /api/admin/problems` | `Problem` CRUD with full test cases | Authenticated Admin | Incomplete |
| **Contest Management** | Admin Contest Management | `GET/POST/PUT/DELETE /api/admin/contests` | `Contest` lifecycle transitions | Authenticated Admin | Incomplete |
| **User Moderation** | Admin User Management | `GET /api/admin/users`, `PATCH /api/admin/users/:id/status` | `User.find()`, `User.findByIdAndUpdate` | Authenticated Admin | Incomplete |
| **KYC Review Queue** | Admin KYC Queue | `GET /api/admin/kyc/pending`, `POST /api/kyc/review/:userId` | `UserKyc.find({ status: "pending" })` | Authenticated Admin | Incomplete |

---

## 6. Marketing, FAQs & Wallet

| Feature | Rebuilt Route / Component | Required API Endpoint | Models & Queries | Authorization | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FAQs** | Homepage & `/faq` | `GET /api/faqs` | Stored FAQ documents or seed data | Public | Incomplete |
| **Why SkillHill** | Homepage | `GET /api/why-choose-us` | Stored CMS features or seed data | Public | Incomplete |
| **Wallet Balance** | `/profile?tab=wallet`, `/dashboard` | `GET /api/wallet/balance` | Wallet balance ledger (PAYMENT_ENABLED=false) | Authenticated Player | Incomplete |
