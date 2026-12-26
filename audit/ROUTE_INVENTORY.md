# SkillHill — Complete Route Inventory

This inventory documents all public pages, authenticated routes, administrative dashboards, nested routes, and modal dialogs across `apps/web` and `apps/admin`.

---

## 1. Public & Marketing Routes (`apps/web`)

### `/` — Marketing Homepage
- **Access**: Public
- **Layout**: `apps/web/src/app/(site)/layout.tsx` (Navbar + Footer)
- **File**: `apps/web/src/app/(site)/page.tsx` (684 lines — exceeds 600-line limit)
- **Major Components**: `Navbar`, `Footer`, `HeroSection`, `ContestCard`, `Marquee`, `Features3`, `Testimonials4`, `Faq6`, `Announcement1`, `WhatsAppButton`
- **Interactive Elements**:
  - Carousel scroll / navigation buttons for live contests
  - Filter / tab controls for contests
  - Accordion expand/collapse for FAQs
  - "Join Contest" CTA opening `JoinContestDialog`
  - WhatsApp support buttons opening `wa.me` links
- **Backend Endpoints Used**:
  - `GET /contests?status=active&limit=10`
  - `GET /why-choose-us`
  - `GET /banners`
  - `GET /faqs`
  - `GET /prizes/recent`
  - `GET /logo`
- **Implementation Status**: Implemented and verified
- **Known Issues**: File exceeds the 600-line component rule (684 lines).

---

### `/contests` — Contest Library & Discovery
- **Access**: Public
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/contests/page.tsx`
- **Major Components**: `ContestCard`, search input, status tabs (`active`, `upcoming`, `settled`, `free`), pagination
- **Interactive Elements**:
  - Search query debounced input
  - Tab switching between contest statuses
  - "Enter Contest" button triggering `JoinContestDialog`
- **Backend Endpoints Used**:
  - `GET /contests?status=:status&search=:q&page=:p&limit=12`
- **Implementation Status**: Implemented and verified

---

### `/contests/[id]` — Contest Overview & Details
- **Access**: Public
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/contests/[id]/page.tsx`
- **Major Components**: Contest rules banner, prize pool distribution table, problem list preview, top participant scoreboard, `JoinContestDialog`
- **Interactive Elements**:
  - "Join Contest" button triggering fee deduction / confirmation dialog
  - "Enter Workspace" button for registered participants
- **Backend Endpoints Used**:
  - `GET /contests/:id`
  - `GET /contests/:id/leaderboard?limit=20`
  - `GET /contests/:id/participate` (when logged in)
- **Implementation Status**: Implemented and verified

---

### `/problems` — Practice Problem Explorer
- **Access**: Public
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/problems/page.tsx`
- **Major Components**: Problem search bar, difficulty dropdown (Easy, Medium, Hard), type filter (Coding, MCQ), language pill selector, problem table
- **Interactive Elements**:
  - Filter selection triggering query param changes
  - Row click navigating to `/problems/[slug]`
- **Backend Endpoints Used**:
  - `GET /problems?difficulty=:d&type=:t&search=:s&language=:l&page=:p`
- **Implementation Status**: Implemented and verified

---

### `/contact` — Support & Contact Page
- **Access**: Public
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/contact/page.tsx`
- **Major Components**: `Contact6` (`watermelon-ui`), `WhatsAppButton`
- **Interactive Elements**:
  - Pre-filled WhatsApp button opening direct chat
  - Direct email links
- **Backend Endpoints Used**: Static page / WhatsApp deep links
- **Implementation Status**: Implemented and verified

---

### `/privacy` & `/terms` — Legal Documentation
- **Access**: Public
- **Layout**: `(site)/layout.tsx`
- **Files**: `apps/web/src/app/(site)/privacy/page.tsx`, `apps/web/src/app/(site)/terms/page.tsx`
- **Major Components**: Semantic typography sections
- **Implementation Status**: Implemented and verified

---

### `/prizes` — Prize Rules & Recent Winners Wall
- **Access**: Public
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/prizes/page.tsx`
- **Major Components**: Prize distribution formula cards, recent winner payout feed
- **Backend Endpoints Used**:
  - `GET /prizes/recent?limit=50`
- **Implementation Status**: Implemented and verified

---

## 2. Authentication Routes (`apps/web`)

### `/login` — User Sign In
- **Access**: Public / Unauthenticated only (redirects to `/dashboard` if `accessToken` cookie exists)
- **Layout**: `apps/web/src/app/(auth)/layout.tsx`
- **File**: `apps/web/src/app/(auth)/login/page.tsx`
- **Major Components**: `FloatingInput`, `FloatingPasswordInput`, `Turnstile`, OAuth buttons (Google, GitHub), `ErrorBanner`
- **Interactive Elements**:
  - Form submit with email/password and Turnstile verification
  - Google / GitHub OAuth popup / redirect buttons
- **Backend Endpoints Used**:
  - `POST /auth/login`
  - `GET /auth/google` & `GET /auth/github`
- **Implementation Status**: Implemented and verified

---

### `/register` — User Sign Up
- **Access**: Public / Unauthenticated only
- **Layout**: `(auth)/layout.tsx`
- **File**: `apps/web/src/app/(auth)/register/page.tsx`
- **Major Components**: Name inputs, email, password, Turnstile widget, OAuth options
- **Backend Endpoints Used**:
  - `POST /auth/register`
- **Implementation Status**: Implemented and verified

---

### `/forgot-password` & `/reset-password` — Password Recovery
- **Access**: Public
- **Files**: `apps/web/src/app/(auth)/forgot-password/page.tsx`, `apps/web/src/app/(site)/reset-password/page.tsx`
- **Major Components**: Email input with Turnstile, password reset form reading `?token=` and `?email=`
- **Backend Endpoints Used**:
  - `POST /auth/forgot-password`
  - `POST /auth/reset-password`
- **Implementation Status**: Implemented and verified

---

### `/auth/callback` — OAuth Callback Landing
- **Access**: Public / Intermediate
- **File**: `apps/web/src/app/auth/callback/page.tsx`
- **Behavior**: Extracts query tokens / triggers session storage sync, dispatches `window.opener.postMessage` or redirects to `/dashboard`
- **Implementation Status**: Implemented and verified

---

## 3. Authenticated Player Routes (`apps/web`)

### `/dashboard` — Player Overview
- **Access**: Authenticated (`RequireAuth`)
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/dashboard/page.tsx`
- **Major Components**: Ongoing contests list, wallet quick balance card, recent submissions feed
- **Backend Endpoints Used**:
  - `GET /auth/me`
  - `GET /wallet/balance`
  - `GET /contests?status=active`
- **Implementation Status**: Implemented and verified

---

### `/profile` — Profile, KYC, Wallet & Settings
- **Access**: Authenticated (`RequireAuth`)
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/profile/page.tsx` (883 lines — violates 600-line rule)
- **Tabs**:
  1. `overview`: Name update, avatar upload to Cloudflare R2
  2. `activity`: Contest participation history, past submissions
  3. `wallet`: Wallet balance card, deposit dialog, withdrawal request form, transaction ledger
  4. `settings`: KYC form (PAN, Bank account, IFSC, UPI ID), password change, account deletion
- **Backend Endpoints Used**:
  - `GET /auth/me`, `PUT /auth/me`
  - `GET /wallet/balance`, `GET /wallet/transactions`
  - `POST /wallet/deposit`, `POST /wallet/withdraw`
  - `GET /auth/kyc/status`, `PUT /auth/kyc`, `GET /auth/kyc/details`
  - `DELETE /auth/me`
- **Implementation Status**: Implemented and verified
- **Known Issues**: Severely bloated file (883 lines).

---

### `/wallet` — Wallet Redirect
- **Access**: Authenticated
- **File**: `apps/web/src/app/(site)/wallet/page.tsx`
- **Behavior**: Calls `redirect("/profile?tab=wallet")`
- **Implementation Status**: Implemented and verified

---

### `/payments` — Payment History & Hold Notice
- **Access**: Authenticated (`RequireAuth`)
- **Layout**: `(site)/layout.tsx`
- **File**: `apps/web/src/app/(site)/payments/page.tsx`
- **Major Components**: Razorpay orders table, Payment Hold amber alert banner, WhatsApp support button
- **Backend Endpoints Used**:
  - `GET /payments?limit=50`
- **Implementation Status**: Implemented and verified

---

## 4. Distraction-Free Focused Coding Routes (`apps/web`)

### `/contests/[id]/workspace` — Live Contest Workspace
- **Access**: Authenticated + Joined participant only
- **Layout**: `apps/web/src/app/(focus)/layout.tsx` (Chrome removed)
- **File**: `apps/web/src/app/(focus)/contests/[id]/workspace/page.tsx` (566 lines)
- **Major Components**:
  - Horizontal problem snap strip & switcher
  - Problem statement pane (`ProblemMetadata`, `ProblemDescription` markdown)
  - CodeMirror 6 code editor (`CodeEditor`)
  - MCQ answer option grid
  - Toolbar (`EditorToolbar`: language dropdown, indent size, reset, copy)
  - Live execution panel (`ResultsPanel`: compilation output, test case verdicts, execution metrics)
  - Synced server countdown timer with expiry triggers
- **Backend Endpoints Used**:
  - `GET /contests/:id`
  - `GET /contests/:id/problems`
  - `GET /languages`
  - `POST /contests/:id/submissions` (mode: "run" or "submit")
  - `GET /contests/:id/submissions/:id` (polling fallback)
  - Authenticated Socket.IO room `user:{userId}`
- **Implementation Status**: Implemented and verified

---

### `/problems/[slug]` — Practice Coding Workspace
- **Access**: Public / Authenticated
- **Layout**: `apps/web/src/app/(focus)/layout.tsx`
- **File**: `apps/web/src/app/(focus)/problems/[slug]/page.tsx`
- **Major Components**: `ProblemViewer` (545 lines) hosting CodeMirror, language switcher, Run/Submit buttons, test case outputs
- **Backend Endpoints Used**:
  - `GET /problems/:slug`
  - `POST /contests/:contestId/submissions`
- **Implementation Status**: Implemented and verified

---

## 5. Administrative Routes (`apps/admin`)

### `/admin/login` — Admin Staff Sign In
- **Access**: Public / Staff only
- **File**: `apps/admin/src/app/admin/login/page.tsx`
- **Major Components**: Email/password form, Turnstile, Card container
- **Backend Endpoints Used**:
  - `POST /admin/auth/login`
- **Implementation Status**: Implemented and verified
- **Known Security Flaw**: Endpoint returns raw JWT tokens in JSON response body.

---

### `/admin` — Operations Dashboard
- **Access**: Staff (`admin` or `creator` role verified by `Shell`)
- **File**: `apps/admin/src/app/admin/page.tsx`
- **Major Components**: Stat cards (Active Contests, Total Users, Platform Fees Earned, Pending KYC count)
- **Backend Endpoints Used**:
  - `GET /admin/stats`
- **Implementation Status**: Implemented and verified

---

### `/admin/contests` — Contest Management List
- **Access**: Staff
- **File**: `apps/admin/src/app/admin/contests/page.tsx`
- **Major Components**: Filter tabs (`all`, `draft`, `active`, `frozen`, `settled`, `cancelled`), contest table, "New Contest" button
- **Backend Endpoints Used**:
  - `GET /contests?status=...`
- **Implementation Status**: Implemented and verified

---

### `/admin/contests/new` & `/admin/contests/[id]` — Contest Editor & State Controller
- **Access**: Staff
- **Files**: `apps/admin/src/app/admin/contests/new/page.tsx`, `apps/admin/src/app/admin/contests/[id]/page.tsx`
- **Major Components**:
  - Contest metadata form (Title, Slug, Start/End times, Type, Entry fee, Prize pool)
  - State machine action buttons: `Publish`, `Freeze`, `Settle`, `Cancel`
  - Submissions inspection link, problem ordering table
- **Backend Endpoints Used**:
  - `POST /contests`, `PUT /contests/:id`
  - `POST /contests/:id/publish`
  - `POST /contests/:id/freeze`
  - `POST /contests/:id/settle`
  - `POST /contests/:id/cancel`
- **Implementation Status**: Implemented and verified

---

### `/admin/contests/[id]/problems/new` & `.../[problemId]` — Problem Editor
- **Access**: Staff
- **Files**: `apps/admin/src/app/admin/contests/[id]/problems/new/page.tsx`, `.../[problemId]/page.tsx`
- **Major Components**:
  - Problem type radio (`coding` vs `mcq`)
  - Statement editor, points, time & memory limits
  - Language selection checkboxes
  - Solution starter template editor
  - Public & Hidden test case manager
  - MCQ option builder and correct answer picker
- **Backend Endpoints Used**:
  - `POST /contests/:id/problems`, `PUT /contests/:id/problems/:id`
  - `POST /contests/:id/problems/:id/testcases`
  - `DELETE /contests/:id/problems/:id/testcases/:testCaseId`
- **Implementation Status**: Implemented and verified

---

### `/admin/users` — User Account Moderation
- **Access**: Admin only
- **File**: `apps/admin/src/app/admin/users/page.tsx`
- **Major Components**: User search table, role selector (`user`, `creator`, `admin`), account status toggles (`active`, `flagged`, `banned`)
- **Backend Endpoints Used**:
  - `GET /admin/accounts`
  - `PUT /admin/accounts/:id/status`
  - `PUT /admin/accounts/:id/role`
- **Implementation Status**: Implemented and verified

---

### `/admin/kyc` — KYC Verification Queue
- **Access**: Admin only
- **File**: `apps/admin/src/app/admin/kyc/page.tsx`
- **Major Components**: Pending KYC queue, decrypted details modal (PAN, Bank Account, IFSC, UPI), Approve/Reject buttons
- **Backend Endpoints Used**:
  - `GET /admin/kyc/pending`
  - `GET /admin/kyc/:userId`
  - `POST /admin/kyc/:userId/verify`
  - `POST /admin/kyc/:userId/reject`
- **Implementation Status**: Implemented and verified

---

### `/admin/payments` — Financial Ledger & Refunds
- **Access**: Admin only
- **File**: `apps/admin/src/app/admin/payments/page.tsx`
- **Major Components**: Transaction list, payment orders table, manual Razorpay refund trigger
- **Backend Endpoints Used**:
  - `GET /admin/payments`
  - `GET /admin/wallet/transactions`
  - `POST /admin/payments/:id/refund`
- **Implementation Status**: Implemented and verified

---

### `/admin/languages` — Judge Language Catalog CMS
- **Access**: Admin only
- **File**: `apps/admin/src/app/admin/languages/page.tsx`
- **Major Components**: Language cards, enable/disable toggle, Docker image input, compile & run command template inputs
- **Backend Endpoints Used**:
  - `GET /languages`
  - `POST /languages`, `PUT /languages/:id`
- **Implementation Status**: Implemented and verified

---

### `/admin/site` — Site Content CMS
- **Access**: Admin only
- **File**: `apps/admin/src/app/admin/site/page.tsx`
- **Major Components**: Logo upload manager, "Why Choose Us" item editor, Banner image manager, FAQ creator
- **Backend Endpoints Used**:
  - `GET/PUT /logo`
  - `GET/POST/PUT/DELETE /why-choose-us`
  - `GET/POST/PUT/DELETE /banners`
  - `GET/POST/PUT/DELETE /faqs`
- **Implementation Status**: Implemented and verified

---

### `/admin/audit` — System Audit Logs
- **Access**: Admin only
- **File**: `apps/admin/src/app/admin/audit/page.tsx`
- **Major Components**: Filterable immutable audit trail (Actor ID, Role, Action, Resource, IP, Timestamp, JSON Details)
- **Backend Endpoints Used**:
  - `GET /admin/audit`
- **Implementation Status**: Implemented and verified
