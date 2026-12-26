# SkillHill — Design System, Tokens & Content Audit

This document records the exact visual identity, typography, color tokens, layout specifications, and copy currently implemented across `apps/web` and `apps/admin`. The rebuild must faithfully preserve this aesthetic without arbitrary redesigns.

---

## 1. Visual Identity & Brand Philosophy

SkillHill is styled as an **authoritative competitive coding arena and financial scoreboard**, not a generic SaaS dashboard.
- **Content-first**: Contests, problems, live scores, and money are the interface; chrome remains minimal and muted.
- **Calm surfaces, loud data**: High-contrast neutral backgrounds with vivid semantic colors reserved strictly for status (live, accepted, warning, error) and brand highlights.
- **Scoreboard aesthetic**: High legibility, tabular numbers (`tabular-nums`) for currency and rankings, and unambiguous feedback states.

---

## 2. Color System & Exact Token Values

Tokens are implemented as HSL channel variables in Tailwind CSS v4 (`@theme inline` in `globals.css`).

### Core Surfaces & Foreground

| Token | Light Mode Value | Dark Mode Value | Usage |
| :--- | :--- | :--- | :--- |
| `--background` | `0 0% 100%` (`#ffffff`) | `240 10% 3.9%` (`#09090b`) | Main canvas background |
| `--foreground` | `240 10% 3.9%` (`#09090b`) | `0 0% 98%` (`#fafafa`) | Primary headers & body text |
| `--card` | `0 0% 100%` (`#ffffff`) | `240 10% 3.9%` (`#09090b`) | Cards, panels, modals |
| `--card-foreground` | `240 10% 3.9%` (`#09090b`) | `0 0% 98%` (`#fafafa`) | Text on cards |
| `--muted` | `240 4.8% 95.9%` (`#f4f4f5`) | `240 3.7% 15.9%` (`#27272a`)| Subdued section fills, code chips |
| `--muted-foreground`| `240 3.8% 46.1%` (`#71717a`) | `240 5% 64.9%` (`#a1a1aa`)| Subtitles, descriptions, timestamps |
| `--border` | `240 5.9% 90%` (`#e4e4e7`) | `240 3.7% 15.9%` (`#27272a`)| Card borders, dividers, inputs |
| `--input` | `240 5.9% 90%` (`#e4e4e7`) | `240 3.7% 15.9%` (`#27272a`)| Form input borders |
| `--ring` | `240 5.9% 10%` (`#18181b`) | `240 4.9% 83.9%` (`#d4d4d8`)| Focus outline rings |

### Brand & Domain Semantics

| Token / Utility | Target Color | Semantic Purpose |
| :--- | :--- | :--- |
| `indigo-600` (`#4f46e5`) | Primary Brand Accent | Action buttons, active navigation, focus rings, brand badges |
| `orange-600` / `orange-500` | Secondary Brand Accent | Problem links, editor run buttons, icons |
| `emerald-600` (`#059669`) | Success / Money-In | Prize winnings, wallet credits, "Accepted" verdict |
| `amber-500` (`#f59e0b`) | Warning / Pending | Pending KYC, queued submissions, payment hold banner |
| `red-600` (`#dc2626`) | Danger / Debit / Error | Wallet debits, "Rejected" verdict, syntax errors |
| `sky-500` / `violet-500` | Informational | Problem difficulty & MCQ tags |

**Binding Rules**:
- Currency values **must always** use `tabular-nums` and be formatted with `inr()` (e.g. `₹20`, `₹1,500`).
- Emerald/Green is strictly reserved for incoming money. Outgoing money / debits use standard foreground or red.

---

## 3. Typography & Hierarchy

Fonts are loaded through `next/font/google`:
- **Primary Interface**: **Inter** (`--font-sans`)
- **Code, Terminal & Tabular Output**: **JetBrains Mono** (`--font-mono`)

### Typographic Scale

| Role | Tailwind Classes | Element |
| :--- | :--- | :--- |
| Hero Page Heading | `text-4xl sm:text-6xl font-extrabold tracking-tight` | `<h1>` |
| Standard Page Title | `text-2xl font-bold tracking-tight` | `<h1>` |
| Section Header Eyebrow | `text-xs font-semibold uppercase tracking-wide text-indigo-600` | `<div>` / `<span>` |
| Card Title | `text-base font-semibold leading-none tracking-tight` | `<h3>` |
| Body Default | `text-sm leading-relaxed text-foreground` | `<p>` |
| Meta / Secondary | `text-xs text-muted-foreground` | `<span>` / `<p>` |
| Metric Stat Value | `text-2xl font-bold tracking-tight tabular-nums` | `<div>` |

---

## 4. Spacing, Borders & Radius Tokens

- **Base Unit**: 4px.
- **Page Container**: `mx-auto max-w-6xl px-4` (marketing up to `max-w-7xl`; auth forms `max-w-md`).
- **Card Padding**: `p-5` default; row lists inside cards `px-5 py-3`.
- **Corner Radii**:
  - `rounded-md` (6px): Code snippets, small pills
  - `rounded-lg` (8px): Form inputs, buttons, notice banners
  - `rounded-xl` (12px): Standard cards, modal dialogs, workspace panels
  - `rounded-full` (9999px): Status pills, avatars
- **Shadows**: `shadow-sm` resting cards, `shadow-md` subtle hover lift. Colored glows and heavy drop-shadows are forbidden.

---

## 5. UI Component Primitives

Implemented in `apps/web/src/components/ui.tsx` and `apps/admin/src/components/ui.tsx`:
1. **Button**: Variants `primary` (`bg-indigo-600 text-white`), `secondary`, `outline`, `ghost`, `danger`, `success`. Sizes: `sm` (`h-8`), `md` (`h-10`), `lg` (`h-11`). Includes loading spinner state and disabled styling.
2. **Card & CardContent**: Structured surface with `rounded-xl border border-border bg-card shadow-sm`.
3. **Badge**: Rounded pill (`rounded-full px-2.5 py-0.5 text-xs font-medium`) mapped to domain statuses.
4. **FloatingInput & FloatingPasswordInput**: Modern floating label inputs with eye toggle for password fields.
5. **Skeleton & Spinner**: Loading placeholders shaped to content to eliminate layout shift.
6. **ErrorBanner**: Amber/Red alert strip for human-actionable errors.
7. **EmptyState**: Dashed-border panel with icon, headline, and clear next action.
8. **StatCard**: Micro-label with big tabular metric value.

---

## 6. Motion & Animation Standards

The only permitted animation library is **`motion` (Framer Motion v11)**:
- **Reveal**: Subtle fade + 16–24px upward rise (`0.5s`, `whileInView`, triggers once).
- **Winners Marquee**: Continuous horizontal CSS animation (`animate-marquee`, 30s linear loop).
- **Workspace/Editor**: Decorative motion is strictly disabled. Compilation output and verdicts update immediately.
- **Accessibility**: `@media (prefers-reduced-motion: reduce)` globally pauses marquees and disables transitions.

---

## 7. Discovered Static Assets & Watermelon UI Components

1. **Brand Assets**:
   - `screenshots/01-home.png`: Official visual snapshot of the homepage.
   - Dynamic site logo loaded from Cloudflare R2 bucket via `SiteLogo` collection.
2. **Watermelon UI Blocks (`apps/web/src/components/watermelon-ui`)**:
   - `announcement-1.tsx`: Top marketing alert banner inside `navbar.tsx`.
   - `contact-6.tsx`: Contact form layout on `/contact`.
   - `error-6.tsx`: Error display box on `/not-found`.
   - `faq-6.tsx`: Accordion question list on homepage.
   - `feature-3.tsx`: 3-card feature grid on homepage.
   - `testimonials-4.tsx`: Embla carousel testimonial review cards on homepage.
3. **Draft Storage Key Convention**:
   - Isolated in browser localStorage: `skillhill:code-draft:practice:[problemId]:[language]` or `skillhill:code-draft:contest:[contestId]:[problemId]:[language]`.
