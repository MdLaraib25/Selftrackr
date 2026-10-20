<div align="center">

# Selftrackr

**Developer Discipline, Daily Execution, and Deep Work Analytics**

A full-stack platform designed for developers to schedule daily time-boxed tasks, maintain consistency streaks, track year-long productivity heatmaps, and participate in structured cohort challenges.

[![Live Application](https://img.shields.io/badge/Production-selftrackr.vercel.app-black?style=flat-square&logo=vercel)](https://selftrackr.vercel.app)
[![API Service](https://img.shields.io/badge/API-selftrackr--production.up.railway.app-black?style=flat-square&logo=railway)](https://selftrackr-production.up.railway.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-blue?style=flat-square&logo=react)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22-green?style=flat-square&logo=node.js)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-green?style=flat-square&logo=postgresql)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey?style=flat-square)](LICENSE)

<br />

[Live Application](https://selftrackr.vercel.app) • [API Endpoint](https://selftrackr-production.up.railway.app/health) • [Documentation](#table-of-contents)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Live Environments](#live-environments)
- [Core Capabilities](#core-capabilities)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Directory Layout](#directory-layout)
- [Local Setup and Installation](#local-setup-and-installation)
- [Environment Configuration](#environment-configuration)
- [Database Migrations](#database-migrations)
- [API Specification](#api-specification)
- [Production Deployment](#production-deployment)
- [Security and Resilience](#security-and-resilience)
- [License](#license)

---

## Overview

Selftrackr is an accountability and productivity platform built specifically for software engineers and builders. It bridges high-level goal setting with daily granular task execution.

Key characteristics:
- **Bounded Daily Planning**: Prevents task bloat through enforced duration constraints (1 to 1440 minutes per task).
- **Timezone-Aware Heatmap**: Tracks a rolling 365-day productivity trajectory aligned with the user's local IANA timezone, displaying dynamic visual milestones for high-intensity workdays (10+ hours).
- **Cohort Challenges**: Enables community organizers to define time-boxed sprints with daily milestone tasks, announcements, and participant check-in verifications.
- **Authentic Metrics**: Leaderboards and analytics strictly reflect verified user data with zero synthetic or mock accounts.
- **Social Export Engine**: Client-side canvas rendering generates branded progress cards for external sharing.

---

## Live Environments

| Surface | Provider | URL | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend** | Vercel | [https://selftrackr.vercel.app](https://selftrackr.vercel.app) | Single Page Application (SPA) |
| **Backend API** | Railway | [https://selftrackr-production.up.railway.app](https://selftrackr-production.up.railway.app) | REST API and Migration Runner |
| **Database** | Supabase | Session Pooler (`postgres.pooler.supabase.com:5432`) | Managed PostgreSQL Database |

---

## Core Capabilities

### 1. Daily Planning and Task Scheduling
- **Duration Boundaries**: Each task requires a defined duration between 1 minute and 24 hours (1440 minutes).
- **Execution States**: Supports `pending`, `partial` (with numeric completion percentage), `completed`, and `not_completed`.
- **Planning Window**: Users can create plans up to 6 days ahead, modify today's schedule, and make retrospective adjustments to yesterday's records. Older dates remain strictly read-only.
- **Rollover Utility**: Duplicate or append unfinished tasks from previous days to future dates.

### 2. Rolling 365-Day Productivity Heatmap
- **Sliding One-Year Window**: Displays exactly the trailing 365 days up to the current date; older dates drop off automatically each day.
- **Timezone Alignment**: Calculates day boundaries based on the client's local IANA timezone (e.g., `Asia/Kolkata`, `America/New_York`) to eliminate UTC shifting bugs.
- **Deep-Work Highlighting**: Days with 10 or more verified hours of completed work trigger dedicated visual indicators.
- **Streak Calculation**: Computes active consecutive streaks, historic longest streaks, and cumulative career hours.

### 3. Cohort Challenges
- **Access Control**: Publicly discoverable challenges or private cohorts protected by unique join codes.
- **Day-by-Day Roadmaps**: Organizers define milestone curriculum, documentation links, and estimated completion times for each day.
- **Participant Verification**: Users check in daily, recording completed work, duration metrics, and retrospective notes.
- **Cohort Leaderboards**: Ranked by check-in rate and adherence percentage.

### 4. Pure Data Leaderboard
- Displays verified registered users ranked by completed hours, active streak lengths, and consistency scores.
- Live telemetry for active platform users and visitors.

### 5. Share Card Studio
- High-fidelity client-side card generator utilizing HTML5 canvas.
- Exports formatted PNG assets for Twitter/X, LinkedIn, and developer portfolios.

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend Client (Vercel)"]
        SPA["React 18 + Vite SPA"]
        API_CLIENT["Unified API Client\n(VITE_API_URL)"]
        SPA --> API_CLIENT
    end

    subgraph Service["Backend Service (Railway)"]
        ROUTER["Express HTTP Router"]
        SECURITY["Security Layer\n(Helmet, Rate Limiter, CORS)"]
        AUTH["JWT Authentication Layer"]
        MIGRATOR["Automatic Migration Runner"]
        
        ROUTER --> SECURITY
        SECURITY --> AUTH
        ROUTER --> MIGRATOR
    end

    subgraph Persistence["Data Layer (Supabase)"]
        POOLER["PostgreSQL Session Pooler\n(SSL Required)"]
        RELATIONAL["Relational Schema\n(users, profiles, plans, tasks, challenges)"]
        POOLER --> RELATIONAL
    end

    API_CLIENT -- "HTTPS / JSON" --> ROUTER
    MIGRATOR -- "DDL Execution" --> POOLER
    ROUTER -- "Parameterized Queries" --> POOLER
```

---

## Technology Stack

### Frontend
- **Framework**: React 18
- **Language**: TypeScript 5.7
- **Bundler**: Vite 5
- **Styling**: Tailwind CSS 3
- **Icons**: Lucide React
- **Asset Rendering**: HTML5 Canvas / SVG

### Backend
- **Runtime**: Node.js 22 (ES Modules)
- **Framework**: Express 4
- **Language**: TypeScript 5.7 (`NodeNext` module resolution)
- **Database Client**: `pg` (node-postgres with connection pooling)
- **Authentication**: JSON Web Tokens (`jsonwebtoken`) and `bcryptjs`
- **Validation**: Zod
- **Security Middleware**: Helmet, CORS, Express-Rate-Limit

### Database
- **Engine**: PostgreSQL 15+ (Hosted via Supabase)
- **Pooling**: Supabase Session Pooler with dedicated SSL termination
- **Migrations**: Custom sequential migration engine with `schema_migrations` ledger

---

## Directory Layout

```text
Selftrackr/
├── client/                     # Frontend client workspace
│   ├── public/                 # Static assets
│   ├── src/
│   │   ├── components/         # ChallengesPage, ShareCardStudio, Heatmap
│   │   ├── types/              # Domain interfaces and API types
│   │   ├── App.tsx             # Root dashboard and routing
│   │   ├── main.tsx            # Application entrypoint
│   │   └── challenges.css      # Core styles and visual keyframes
│   ├── index.html              # HTML shell
│   ├── vite.config.ts          # Build configuration and development proxy
│   └── vercel.json             # SPA rewrites for client-side routing
├── server/                     # Backend API workspace
│   ├── migrations/             # SQL schema migrations
│   │   ├── 001_initial.sql     # Baseline tables (users, profiles, plans, tasks)
│   │   ├── 002_task_limits.sql # Validation constraints (1-1440 min)
│   │   └── 003_challenges.sql  # Cohorts, milestones, and check-ins
│   ├── src/
│   │   ├── middleware/         # Authentication and error handling
│   │   ├── routes/             # auth, profiles, plans, stats, challenges
│   │   ├── utils/              # Domain helper functions
│   │   ├── app.ts              # Express initialization and CORS setup
│   │   ├── config.ts           # Environment variable validation
│   │   ├── db.ts               # PostgreSQL connection pool configuration
│   │   ├── index.ts            # Server entrypoint and lifecycle bindings
│   │   └── migrate.ts          # Non-destructive migration executor
│   ├── railway.json            # Subdirectory Railway deployment configuration
│   └── tsconfig.json           # Server TypeScript configuration
├── nixpacks.toml               # Container build instructions for Nixpacks
├── package.json                # Root package descriptor and workspaces
├── railway.json                # Root Railway deployment configuration
└── vercel.json                 # Root Vercel build and routing configuration
```

---

## Local Setup and Installation

### Prerequisites
- Node.js 20.x or 22.x LTS
- npm 10.x or higher
- A running PostgreSQL database (local or Supabase instance)

### 1. Clone Repository
```bash
git clone https://github.com/MdLaraib25/Selftrackr.git
cd Selftrackr
```

### 2. Configure and Run Backend
```bash
cd server
cp .env.example .env
```

Edit `server/.env`:
```env
PORT=3001
NODE_ENV=development
DATABASE_URL=postgres://postgres:[USER]:[PASSWORD]@[HOST]:5432/postgres?sslmode=require
JWT_SECRET=replace_with_a_secure_random_string_of_at_least_32_characters
CLIENT_URL=http://localhost:5173
```

Install dependencies and compile:
```bash
npm install
npm run build
```

Run schema migrations:
```bash
npm run db:migrate
```

Start backend development server:
```bash
npm run dev
```

### 3. Configure and Run Frontend
In a separate terminal window:
```bash
cd client
cp .env.example .env
```

Edit `client/.env`:
```env
# Leave empty during local development to use the Vite reverse proxy
VITE_API_URL=
```

Install dependencies and start development server:
```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Environment Configuration

### Backend (`server/.env`)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. Must include `sslmode=require` for hosted platforms. |
| `JWT_SECRET` | Yes | Cryptographic secret for signing auth tokens (minimum 32 characters). |
| `CLIENT_URL` | Yes | Comma-delimited origins permitted by CORS (e.g. `https://selftrackr.vercel.app`). |
| `PORT` | No | Port to listen on (defaults to `3001` locally; injected by Railway in production). |
| `NODE_ENV` | No | Environment mode: `development` or `production`. |

### Frontend (`client/.env`)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | Production | Absolute base URL of the backend API (e.g. `https://selftrackr-production.up.railway.app`). Empty in development. |

---

## Database Migrations

Database migrations are located in [`server/migrations/`](server/migrations) and executed sequentially:

1. `001_initial.sql`: Sets up `pgcrypto`, `users`, `profiles`, `daily_plans`, and `tasks`.
2. `002_task_duration_limits.sql`: Implements bounds on task duration (1 to 1440 minutes).
3. `003_challenges.sql`: Sets up `challenges`, `challenge_days`, `challenge_tasks`, `challenge_participants`, and `challenge_checkins`.

Migrations run automatically upon application startup in `server/src/index.ts` via an advisory-safe ledger (`schema_migrations`). They can also be executed manually via:
```bash
cd server && npm run db:migrate
```

---

## API Specification

All endpoints communicate via JSON. Authenticated endpoints require an HTTP header:
```text
Authorization: Bearer <jwt_token>
```

### Authentication
| Method | Route | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Register new account (`fullName`, `username`, `email`, `password`) |
| `POST` | `/api/auth/login` | Authenticate user and receive access token |
| `GET` | `/api/auth/me` | Fetch authenticated session profile |

### User Profiles and Analytics
| Method | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/api/profiles/me?timezone={tz}` | Current user profile, completed hours, streaks, and 365-day heatmap |
| `PATCH` | `/api/profiles/me` | Update bio, profession, target goal, target date, and social URLs |
| `GET` | `/api/profiles/leaderboard` | Global leaderboard sorted by verified completed hours and streak length |
| `GET` | `/api/profiles/:username` | Public profile query |

### Daily Plans and Tasks
| Method | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/api/plans/:date` | Fetch plan and task array for date (`YYYY-MM-DD`) |
| `PATCH` | `/api/plans/:date` | Update plan title |
| `DELETE` | `/api/plans/:date` | Remove plan and associated tasks |
| `POST` | `/api/plans/:date/tasks` | Create task (`title`, `estimatedMinutes` [1–1440], `notes`) |
| `PATCH` | `/api/plans/tasks/:taskId` | Modify status (`pending`, `partial`, `completed`), duration, order |
| `DELETE` | `/api/plans/tasks/:taskId` | Delete specific task |
| `POST` | `/api/plans/:date/copy` | Rollover tasks to target date (`append` or `replace`) |

### Cohort Challenges
| Method | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/api/challenges` | List available public challenges and user enrollments |
| `POST` | `/api/challenges` | Create challenge (`title`, `durationDays`, `visibility`, `startDate`) |
| `GET` | `/api/challenges/:id` | Retrieve challenge roadmap, days, announcements, and tasks |
| `POST` | `/api/challenges/join` | Join cohort using unique join code |
| `POST` | `/api/challenges/:id/days/:dayNum/checkin` | Submit daily milestone verification |

### Health Verification
| Method | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Diagnostic check for HTTP listener and database pool responsiveness |

---

## Production Deployment

### Backend (Railway)
1. Link repository to a new Railway project.
2. In **Service Settings**:
   - Set **Root Directory** to `server`.
   - Set **Build Command** to `npm run build`.
   - Set **Start Command** to `npm start`.
3. In **Variables**, define `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL`, and `NODE_ENV=production`.
4. The service will compile TypeScript to `dist/` and bind to `0.0.0.0:${PORT}`.

### Frontend (Vercel)
1. Import repository into Vercel.
2. In **Project Settings**:
   - Set **Root Directory** to `client` (or use root with included `vercel.json`).
   - Framework preset: `Vite`.
3. In **Environment Variables**, define:
   - `VITE_API_URL`: Your production backend URL (e.g., `https://selftrackr-production.up.railway.app`).
4. Trigger deployment. The build runs `tsc -b && vite build` and generates the static assets.

---

## Security and Resilience

- **Rate Limiting**: Tiered rate limiters protect `/api/auth` (strict brute-force mitigation) and general `/api` routes.
- **Header Hardening**: `helmet` manages HTTP security headers, CSP guidelines, and frameguard protections.
- **CORS Validation**: Cross-Origin requests are strictly validated against production domains and authorized Vercel preview environments.
- **Credential Storage**: Passwords hashed using bcrypt with salt rounds. Raw passwords are never persisted.
- **SQL Injection Prevention**: All database interactions use parameterized queries via `pg`.
- **Graceful Shutdown**: Server captures `SIGTERM` signals and cleanly drains database connection pools before process exit.

---

## License

This project is open-source software licensed under the [MIT License](LICENSE).
