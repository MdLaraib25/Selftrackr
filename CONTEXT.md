# Selftrackr — Full Project Context

> Reference this file (`@CONTEXT.md` in Cursor chat) whenever you need exact
> schema columns, endpoint names, algorithm details, or pricing numbers.
> `.cursorrules` holds the always-on behavior rules; this file is the spec.
> All decisions below are final. Do not suggest alternative stacks,
> architectures, or naming — implement what's written here.

---

## 0. CURRENT BUILD PHASE — READ FIRST

**We are building PHASE 1 only: the Free tier, end-to-end, deployed live.**
Pro and Premium features (Discipline Score, AI coaching, payments,
messaging, leaderboards, exports, etc.) are documented in full below for
future reference, but **are not to be built or wired into the UI yet**.

Build the complete 13-table database schema now (it's cheap to get right
once), and structure the codebase so Pro/Premium slot in later without
rewrites — but only implement and expose Free-tier functionality.

**Definition of done for Phase 1:** a fast, polished, fully responsive,
senior-designer-quality planner + timer + basic-analytics + social(follow)
app, live on Vercel + Railway + Supabase, with zero payment or paywall UI
visible anywhere.

---

## 1. PRODUCT OVERVIEW

**App name:** Selftrackr
**Tagline:** "Track yourself. Prove yourself."

A full-stack SaaS daily planner that learns how the user works. Tracks
behavioral data over time to eventually compute a Discipline Score, detect
patterns, and provide personalized productivity intelligence (Pro/Premium,
later phase). Not a basic to-do app — real subscription payments (later),
behavioral analytics, social features, and AI coaching are all part of the
long-term product, but **Phase 1 ships only the Free-tier core loop.**

**Core loop:** Plan → Track → Analyze → Learn → Recommend → Improve → Share → Return

**Three pillars:**
1. Planning — users manually build day/week/month plans task by task
2. Tracking — live countdown timers, event logging, completion tracking
3. Intelligence — Discipline Score, pattern detection, AI insights (Phase 2+)

---

## 2. TECH STACK — NON-NEGOTIABLE

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS v3 |
| State | Zustand (no Redux, no Context API for global state) |
| Charts | Recharts |
| Drag & Drop | dnd-kit |
| Date utils | date-fns |
| Email | Resend *(Pro phase)* |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL via Supabase (hosted) |
| Auth | Supabase Auth (email + Google OAuth) |
| Validation | Zod, shared between client and server |
| Payments | Razorpay (India) + Stripe (international) *(Pro phase)* |
| AI | OpenAI GPT-4o mini *(Premium phase only)* |
| Cron | node-cron (in-process, no external service) |
| Deploy | Vercel (client) + Railway (server) |
| Error tracking | Sentry (both client and server) |
| IDE | Cursor AI with `.cursorrules` |

---

## 3. MONOREPO FOLDER STRUCTURE

```
selftrackr/
├── apps/
│   ├── client/                   React 18 + Vite frontend
│   │   └── src/
│   │       ├── api/              all API call functions
│   │       ├── components/
│   │       │   ├── ui/           base primitives
│   │       │   ├── layout/       Sidebar, Header, AppShell
│   │       │   ├── plan/         DayPlan, TaskCard, TaskForm
│   │       │   ├── timer/        TimerRing, FocusMode
│   │       │   ├── analytics/    ScoreCard, HeatmapCalendar
│   │       │   ├── social/       ProfileCard, MessageThread
│   │       │   ├── achievements/ AchievementBadge
│   │       │   └── upgrade/      UpgradePrompt, PricingCard   ← Phase 2, don't build yet
│   │       ├── hooks/            useAuth, useTimer, usePlan
│   │       ├── pages/            one file per route
│   │       ├── stores/           Zustand stores
│   │       └── lib/              supabase.ts, axios.ts, utils.ts
│   └── server/                   Node.js + Express backend
│       └── src/
│           ├── config/           supabase, openai, razorpay, stripe
│           ├── middleware/       auth, requireTier, validate, rateLimit
│           ├── routes/           one file per domain
│           ├── controllers/      thin — only call services
│           ├── services/         all business logic lives here
│           ├── jobs/             cron jobs
│           ├── schemas/          Zod validation schemas
│           ├── db/
│           │   ├── migrations/   001-016 SQL files
│           │   └── queries/      complex reusable SQL
│           └── utils/            asyncHandler, ApiError, logger
└── packages/
    └── shared/                   types, schemas, constants
        └── src/
            ├── types/            User, Task, Plan, Session etc
            ├── schemas/          shared Zod schemas
            └── constants/        TIER_RANK, DIFFICULTY_WEIGHTS
```

Shared package imported as: `@selftrackr/shared`

---

## 4. SUBSCRIPTION TIERS & PRICING (future reference — not built in Phase 1)

All prices USD. Razorpay/Stripe handle local currency conversion.

**Standard:** Free $0 forever · Pro $6/mo or $49/yr · Premium $14/mo or $109/yr
**Launch offer (locked forever, limited spots):** Pro $4/mo or $39/yr (first
500 users) · Premium $9/mo or $89/yr (first 100 users)

`is_launch_price = true` set on the subscription row at activation; every
renewal webhook charges the locked price if true, never current standard.

Pricing page display: `~~$72/yr~~ → $39/yr → "Save $33"` (dollar amount,
not percentage). No lifetime plans at launch. One global USD price, no
INR-specific pricing.

`TIER_RANK = { free: 0, pro: 1, premium: 2 }`

---

## 5. FEATURE MATRIX BY TIER

### FREE ($0) — **BUILD THIS NOW**
- Daily planner: tasks, priorities, categories, notes
- Timer: start, pause, resume, end per task
- Partial completion: log % done, auto-calculate actual minutes
- Copy plan to another day
- Carry-forward: incomplete tasks auto-move to next day
- Focus mode: fullscreen distraction-free timer
- Basic streak: plan + study activity (NOT just login)
- Basic analytics: planned vs actual, completion % (7-day only)
- Public profile + follow/unfollow system
- Basic achievements (earned by behavior, never by payment)
- Plan templates: maximum 3

### PRO ($6/mo) — **defer to Phase 2**
Everything in Free, plus: unlimited templates, full history, Discipline
Score, pattern detection, estimation intelligence, peak/energy window
analysis, weekly review report, weekly email digest, Monthly Rewind, CSV/JSON
export, messaging (DMs), advanced achievements + showcase, opt-in
leaderboards.

### PREMIUM ($14/mo) — **defer to Phase 2**
Everything in Pro, plus: advanced pattern intelligence, AI coaching (GPT-4o
mini explains computed facts), custom Discipline Score weights (5 sliders,
sum to 100%), personal read-only API, advanced Monthly Rewind, full
achievement showcase (5 pinned), premium badge, priority support, early
access.

### NOT IN V1 (v2, after real data)
ML completion probability prediction, lifetime plans.

---

## 6. DISCIPLINE SCORE ALGORITHM (Phase 2 — build schema/events now, UI later)

```
Score (0-100) = (S1×0.30) + (S2×0.25) + (S3×0.15) + (S4×0.15) + (S5×0.15)
```

- **S1 — Completion Rate (30%):** `(actual_minutes / planned_minutes) × 100`, capped at 100. Over-completing does not inflate score.
- **S2 — Difficulty Weight (25%):** Deep=2×, Hard=1.5×, Medium=1×, Easy=0.5×. `earned_points / max_points × 100`. Planning only easy tasks caps S2 low even at 100% completion.
- **S3 — Start Time Accuracy (15%):** full score within 10 min of planned start, linear decay to 0 at 30+ min late.
- **S4 — Task Order Adherence (15%):** % of tasks completed in planned sequence.
- **S5 — Pending Ratio (15%):** `(1 − carry_forward_count / total_tasks) × 100`. Every carry-forward reduces daily score.

All 5 signals computed from `task_events`, not final task status. Premium
users adjust weights via sliders (must sum to 100%). Display: raw daily
score as a dot + 7-day rolling average as a trend line.

**Score bands:** 90–100 Elite · 75–89 Strong · 60–74 Developing ·
40–59 Inconsistent · 0–39 Rebuilding

Even though the Score UI is Phase 2, **log all task_events now** (event
types below) since Discipline Score is computed retroactively from them —
capturing this data from day one means Phase 2 has real history to show.

---

## 7. DATABASE — 13 TABLES (build all 13 now, RLS on everywhere)

All tables: UUID PKs, `created_at TIMESTAMPTZ DEFAULT NOW()`, RLS ON.
Server uses SERVICE ROLE KEY. Client uses ANON KEY.

1. **users** — profile, tier, `score_weights` JSONB, streak, `is_launch_user`, privacy settings
2. **subscriptions** — provider, plan, status, `is_launch_price`, `price_usd_cents`, period dates *(rows won't be created until Phase 2, but table exists)*
3. **daily_plans** — `UNIQUE(user_id, plan_date)`, score cached
4. **tasks** — difficulty enum, status enum, `carry_from_task_id` FK, `days_pending`
5. **task_events** — event log, behavioral source of truth. Event types: `TASK_CREATED, TASK_STARTED, TASK_PAUSED, TASK_RESUMED, TASK_COMPLETED, TASK_PARTIAL, TASK_SKIPPED, TASK_CARRIED_FORWARD, PLAN_COPIED, STUDY_SESSION_STARTED, STUDY_SESSION_ENDED`
6. **study_sessions** — `timer_start TIMESTAMPTZ` = source of truth, `is_active` boolean for refresh recovery
7. **analytics_snapshots** — cached daily/weekly/monthly, `data` JSONB, `UNIQUE(user_id, snapshot_type, period_start)`
8. **achievements** — definitions, keyed by unique string `key`
9. **user_achievements** — `earned_at`, `is_pinned` (max 2 pinned Free/Pro in this phase's UI — just don't build pin limits beyond what's needed for Free)
10. **follows** — `CHECK(follower_id != following_id)`
11. **conversations** — `CHECK(participant_a < participant_b)` *(table only — messaging UI is Pro phase)*
12. **messages** — `is_deleted` soft delete *(table only)*
13. **notifications** — type enum, `related_id` UUID

Full copy-paste-ready SQL for all 16 migrations (13 tables + indexes + RLS +
seed achievements) is in the uploaded PDF `ProductivityOS_Monorepo_Structure.pdf`
— use it verbatim.

---

## 8. API STRUCTURE

Base URL: `/api/v1`. Protected routes: `Authorization: Bearer <supabase_jwt>`

**Build and expose now (Free tier):**
- `/auth` — register, login
- `/users` — profile CRUD, search
- `/plans` — CRUD, copy, templates (max 3 enforced server-side)
- `/tasks` — CRUD, complete, partial, skip, reorder
- `/sessions` — start, pause, resume, end, active
- `/analytics` — heatmap, basic weekly/planned-vs-actual (7-day window only — no Pro-gated routes active)
- `/follows` — follow, unfollow, followers, following
- `/notifications` — list, mark read
- `/achievements` — definitions, mine, pin (basic only)

**Exists in spec, not wired yet (Phase 2):**
`/payments/*`, `/conversations/*`, `/leaderboard`, `/export/*`,
`/analytics/score`, `/analytics/patterns`, `/analytics/estimation`,
`/analytics/energy-windows`, `/analytics/ai-insights`

---

## 9. MIDDLEWARE CHAIN (SERVER)

1. **auth.middleware.ts** — verifies Supabase JWT, attaches `req.user`. 401 if missing/invalid.
2. **requireTier.middleware.ts** — factory `requireTier('pro')`/`requireTier('premium')`. Build it now as a real, correct utility, but no Free-tier route should call it with anything above `'free'` yet. Returns 403: `{ error: 'upgrade_required', required_tier, current_tier, upgrade_url: '/pricing' }`.
3. **validate.middleware.ts** — factory `validate(zodSchema)` parses `req.body`. 400 with Zod error details on failure.
4. **rateLimiter.middleware.ts** — 100 req/15min general, 10 req/hour on `/auth`. Webhook routes exempt (not relevant yet).
5. **errorHandler.middleware.ts** — last middleware. Catches all `asyncHandler` errors. Returns `ApiError` statusCode or 500.

---

## 10. CRITICAL IMPLEMENTATION RULES

**TIMER (most common bug — do it right):**
- NEVER use `setInterval` alone; it resets on refresh.
- `POST /sessions/start` → server stores `timer_start = NOW()`, `is_active = true`.
- Client `setInterval` is UI display only; sync to server every 30s.
- On page load → `GET /sessions/active` → if active session exists → `elapsed = Date.now() - timer_start` → init countdown.
- Server timestamp is ALWAYS the source of truth.

**RLS RULES:**
- Users only see their own data in all private tables.
- Enable RLS in Supabase Dashboard before running policies.
- Test manually: log in as User A, verify cannot read User B's tasks, plans, sessions.
- Server uses service role key and bypasses RLS intentionally for cron jobs.

**CARRY-FORWARD:**
- Cron `'59 23 * * *'` (23:59 nightly). Find pending tasks today → create copies in tomorrow's plan → set `carry_from_task_id` → increment `days_pending`. Update original status to `'carried'`. `days_pending >= 3` → flag as chronic avoidance in UI.

**PAYMENTS / AI INSIGHTS:** Deferred to Phase 2 — rules documented for
later: never activate subscriptions client-side (webhook-verified only),
never send raw task data to OpenAI (aggregated facts only).

---

## 11. UPGRADE TRIGGER SYSTEM (Phase 2 — do not build yet)

Documented for future reference: 10 contextual upgrade moments
(7-day history wall, 4th template, Discipline Score lock, DM attempt,
export attempt, etc.) built as `<UpgradePrompt feature="x" tier="pro" />`.
**Not implemented in Phase 1** — no upgrade banners, no pricing page, no
paywall UI anywhere in the Free-tier build.

---

## 12. NAMING CONVENTIONS

**Files:** React components `PascalCase.tsx` · Hooks `useFeatureName.ts` ·
Services `name.service.ts` · Routes `name.routes.ts` · Controllers
`name.controller.ts` · Zod schemas `name.schema.ts` · SQL migrations
`NNN_verb_noun.sql` · Cron jobs `name.job.ts`

**Code:** TS types `PascalCase` · Constants `SCREAMING_SNAKE` · DB columns
`snake_case` always · API JSON keys camelCase (client) / snake_case (DB,
transform in service) · Git commits `feat: fix: chore: refactor: test: docs:`

---

## 13. ARCHITECTURE RULES

- Controllers thin — only call services, return responses.
- All business logic lives in services only.
- All routes use `asyncHandler` wrapper — no try/catch in routes.
- No DB queries in controllers or routes, ever.
- Shared types imported from `@selftrackr/shared` in both apps.
- Client axios instance has JWT interceptor — attaches Bearer token automatically.
- Server Supabase client uses service role key (admin). Client Supabase client uses anon key (RLS enforced).

---

## 14. ENVIRONMENT VARIABLES

**CLIENT (`.env` in `apps/client`):**
```
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
VITE_API_URL=http://localhost:3001/api/v1
VITE_APP_URL=http://localhost:5173
```

**SERVER (`.env` in `apps/server`) — Phase 1 subset:**
```
PORT=3001
NODE_ENV=development
CLIENT_URL=http://localhost:5173
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_JWT_SECRET
SENTRY_DSN
```

**Phase 2 additions (leave undefined for now, don't scaffold code that
requires them):** `RAZORPAY_*`, `STRIPE_*`, `OPENAI_API_KEY`,
`RESEND_API_KEY`, `FROM_EMAIL`, `LAUNCH_PRO_SPOTS_TOTAL`,
`LAUNCH_PREMIUM_SPOTS_TOTAL`.

---

## 15. PHASE 1 BUILD ORDER — FREE TIER, EXACT SEQUENCE

**Step 1** — Monorepo scaffold + root config files (pnpm-workspace.yaml,
root package.json, turbo.json, .prettierrc, .gitignore)

**Step 2** — Shared package (types, constants, Zod schemas — full set,
including Pro/Premium types, since they're cheap to define now)

**Step 3** — Supabase project + run all 16 SQL migrations (full 13-table
schema, indexes, RLS policies, seed achievements) — build the whole DB now
even though only Free features touch it yet

**Step 4** — Server foundation: env validation, Supabase admin client, auth
middleware, error handler, asyncHandler, `requireTier` utility (built but
unused above 'free' for now)

**Step 5** — Auth routes (register, login — test with Postman/Thunder Client)

**Step 6** — Client foundation: Supabase client, axios with JWT
interceptor, Zustand stores, login/register pages — **styled to the UI bar
in `.cursorrules` from the very first page**

**Step 7** — Plans & Tasks: full CRUD, dnd-kit reorder, copy plan,
templates capped at 3

**Step 8** — Timer & Sessions: timestamp-based timer, focus mode, refresh
recovery via `GET /sessions/active`

**Step 9** — Basic Analytics: planned-vs-actual chart, completion %,
7-day-only heatmap/history wall (no Discipline Score yet, but log
`task_events` fully so Phase 2 has data)

**Step 10** — Social (Free scope only): follows, public profiles, basic
achievements, notifications

**Step 11** — Polish pass: empty/loading/error states, responsive audit
(375/768/1024/1440px), dark mode, micro-interactions, accessibility pass

**Step 12** — Production & Deploy: Sentry, rate limiting, RLS audit, deploy
server to Railway, deploy client to Vercel, verify auth + full flow live,
custom domain if ready

**Explicitly deferred to Phase 2 (do not start):** Discipline Score engine,
pattern detection, estimation intelligence, weekly review/email digest,
Monthly Rewind, messaging, leaderboards, AI coaching, Razorpay/Stripe,
upgrade trigger system, pricing page.

---

## 16. UI/UX STANDARD (also see `.cursorrules` — this is the always-on version)

Every screen must read as senior-product-designer quality: deliberate
hierarchy, real design tokens (color/spacing/radius/shadow/type scales
defined once, reused everywhere), purposeful motion, designed empty/
loading/error states, full responsiveness (375→1440px), dark mode from
day one, and accessible markup. The timer and basic analytics chart are
the app's signature visual moments — invest the most polish there. No
default-Tailwind, no unstyled tutorial-app look, anywhere.

---

## 17. RESUME IMPACT (for later, once Pro/Premium ship)

Target resume bullet (fill in once full product is live):
"Built Selftrackr — a full-stack SaaS (React, Node.js, PostgreSQL/Supabase)
with Free/Pro($6)/Premium($14) subscription tiers via Razorpay + Stripe
webhook integration and launch-price locking system. Features a 5-signal
Discipline Score algorithm, event-based behavioral analytics, pattern
detection across 30 days, GPT-4 AI coaching, cron-automated weekly reviews
+ Monday email digests, social profiles with follow/DM, 10-trigger upgrade
conversion system, and personal read-only API."

Phase 1 (this build) lays the full data + architecture foundation for that
bullet to become true later — nothing here is throwaway work.

---

## 18. SOURCE DOCUMENTS

Full copy-paste-ready SQL, every file explained, and the original 90-day
plan live in the two uploaded PDFs:
- `ProductivityOS_Monorepo_Structure.pdf` — folder tree, all 16 migrations, env files, Supabase setup guide
- `ProductivityOS_Final_v3.pdf` — pricing math, feature matrix, Discipline Score, full API list, payment flow, 90-day plan, resume prep

Reference them directly when you need exact SQL or endpoint bodies.
