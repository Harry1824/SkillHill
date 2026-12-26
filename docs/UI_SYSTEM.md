# SkillHill — Design System & UI Specification

## 1. Brand Philosophy & Scoreboard Aesthetic

SkillHill is an **authoritative competitive coding arena**, not a generic SaaS dashboard:
- **Content First**: Contests, code editor, live rankings, and prize money are the interface; chrome remains minimal and muted.
- **Calm Surfaces, Loud Data**: High-contrast dark neutral surfaces (`#09090b`) with vivid semantic colors reserved strictly for status and highlights.
- **Scoreboard Aesthetic**: Tabular numbers (`tabular-nums`) for currency and rankings, unambiguous feedback states, and strict avoidance of decorative clutter.

---

## 2. Color Palette & Exact Token Channels

Tokens are implemented as HSL channel variables consumed by Tailwind CSS:

### Neutral Canvas & Surfaces

| Token | HSL Channel | Hex Approximation | Usage |
| :--- | :--- | :--- | :--- |
| `--background` | `240 10% 3.9%` | `#09090b` | Main canvas background |
| `--foreground` | `0 0% 98%` | `#fafafa` | Primary text and headings |
| `--card` | `240 10% 3.9%` | `#09090b` | Cards, modal panels, workspace containers |
| `--muted` | `240 3.7% 15.9%` | `#27272a` | Secondary backgrounds, chips |
| `--muted-foreground` | `240 5% 64.9%` | `#a1a1aa` | Subtitles, meta tags, timestamps |
| `--border` | `240 3.7% 15.9%` | `#27272a` | Card borders, dividers, inputs |
| `--ring` | `240 4.9% 83.9%` | `#d4d4d8` | Focus ring outline |

### Brand & Domain Semantics

| Color / Token | Hex | Semantic Purpose |
| :--- | :--- | :--- |
| **Orange-500 / 600** (`--primary`) | `#f97316` / `#ea580c` | **Primary Brand Accent**: CTAs, active highlights, Trophy brand mark, focus rings |
| **Emerald-600** | `#059669` | Success / Money-In / Accepted verdict ("AC") |
| **Amber-500** | `#f59e0b` | Warning / Pending state / Medium difficulty |
| **Red-600** | `#dc2626` | Danger / Money-Out / Rejected verdict ("WA") |
| **Sky-500** | `#0ea5e9` | Informational chips / Problem difficulty |

**Binding Rule**: Orange is the core brand identity. Emerald/Green is strictly reserved for incoming money / prize credits. Debits and payments out use standard text or red.

---

## 3. Typography & Hierarchy

Fonts are loaded with Google Fonts and CSS variables:
- **UI & Headings**: **Inter** (`--font-sans`)
- **Code & Numbers**: **JetBrains Mono** (`--font-mono`)

| Element | Tailwind Classes | Description |
| :--- | :--- | :--- |
| **Hero Heading** | `text-4xl sm:text-6xl font-extrabold tracking-tight` | Marketing hero headlines (`<h1>`) |
| **Page Title** | `text-2xl font-bold tracking-tight` | Standard section and dashboard titles (`<h1>`) |
| **Section Eyebrow** | `text-xs font-semibold uppercase tracking-wide text-orange-400` | Pre-header badge |
| **Card Title** | `text-base font-semibold leading-none tracking-tight` | Card headings (`<h3>`) |
| **Body Text** | `text-sm leading-relaxed text-foreground` | General paragraph copy |
| **Stat Metric** | `text-2xl font-bold tracking-tight tabular-nums` | Leaderboard ranks and prize values |

---

## 4. Shared UI Component Library (`@skillhill/ui`)

All primitives are exported from `packages/ui`:

1. **BrandLogo**: Canonical SkillHill Trophy vector glyph in orange with bold sans-serif text.
2. **Button**: Supports `primary` (brand orange `#ea580c`), `secondary`, `outline`, `ghost`, `danger`, and `success` variants. Includes native `loading` state with spinner.
3. **Input**: Bounded height `h-10`, dark background (`bg-zinc-900`), and accessible focus ring (`focus-visible:ring-orange-500`).
4. **Card & CardHeader / CardContent**: Rounded card container with `rounded-xl border border-zinc-800 bg-zinc-900/70`.
5. **Badge**: Rounded pill with status-mapped variants (`default`, `orange`, `indigo`, `secondary`, `outline`, `success`, `warning`, `danger`, `info`).
6. **StatCard**: Micro-label with large tabular value and optional icon.
7. **Accordion**: Accessible single/multiple disclosure component with keyboard arrow navigation and animated chevron.
8. **Marquee**: Continuous horizontal ticker for social proof and recent winners.
9. **Dialog**: Accessible modal dialog with focus trap, backdrop blur, and Escape key handling.
10. **Tabs**: Accessible tab switcher (`Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`).
11. **EmptyState**: Dashed-border placeholder with icon, headline, and next action.
12. **ErrorBanner**: Accessible alert box (`role="alert"`) with retry action.
13. **Skeleton & Spinner**: Content-shaped pulse and spinning indicators to avoid layout shift.

---

## 5. Accessibility Guidelines

- **Focus Visibility**: Every interactive control includes high-contrast focus rings (`focus-visible:ring-2 focus-visible:ring-offset-2`).
- **Semantic Landmarks**: Pages contain a single `<main>` element, `<header>`, `<footer>`, and labeled `<nav aria-label="...">` elements.
- **Motion Reduction**: `@media (prefers-reduced-motion: reduce)` globally disables transitions and animations.
- **Screen Reader Support**: Decorative icons include `aria-hidden="true"`, and async status updates utilize `role="status"` or `aria-live="polite"`.
