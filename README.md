<div align="center">

# 🔥 Selftrackr

### **The Developer Discipline, Accountability & Deep Work Platform**

Track daily execution, maintain unbroken consistency streaks, compete in time-boxed community challenges, and visualize deep-work hours with a dynamic 365-day productivity heatmap.

[![Live App](https://img.shields.io/badge/Live%20Demo-selftrackr.vercel.app-brightgreen?style=for-the-badge&logo=vercel)](https://selftrackr.vercel.app)
[![API Status](https://img.shields.io/badge/API-Online%20(Railway)-0B0D0E?style=for-the-badge&logo=railway)](https://selftrackr-production.up.railway.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22-339933?style=for-the-badge&logo=nodedotjs)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?style=for-the-badge&logo=tailwindcss)](https://tailwindcss.com/)

<br />

<p align="center">
  <a href="https://selftrackr.vercel.app"><strong>Explore the Live Platform »</strong></a>
  <br />
  <br />
  <a href="#-key-features">Key Features</a> •
  <a href="#-tech-stack">Tech Stack</a> •
  <a href="#-system-architecture">Architecture</a> •
  <a href="#-getting-started">Getting Started</a> •
  <a href="#-api-reference">API Reference</a> •
  <a href="#-deployment">Deployment</a>
</p>

</div>

---

## ⚡ Overview

**Selftrackr** is built specifically for software engineers, competitive programmers, and builders who understand that raw talent without relentless daily discipline produces mediocre results. 

Instead of bloated task managers or generic to-do lists, Selftrackr combines:
1. **Ruthless Daily Execution**: Time-boxed planning with strict bounds (1–1440 min) and granular status states.
2. **Visual Consistency (The 365-Day Flame Heatmap)**: A rolling 1-year LeetCode-inspired activity grid featuring animated flame effects on days with 10+ hours of deep work.
3. **Cohort Challenges**: Community-driven challenges (like `#100DaysOfCode` or `30-Day LeetCode Sprint`) with daily structured tasks, announcements, and participant check-ins.
4. **Pure Real Data Leaderboards**: No mock data or fake bot accounts—only authentic, verified hours and streaks from registered developers.
5. **Share Card Studio**: Generate aesthetic, high-resolution share cards formatted for X (Twitter), LinkedIn, and Instagram.

---

## 🚀 Live Deployments

| Component | Platform | URL | Status |
| :--- | :--- | :--- | :--- |
| **Frontend** | Vercel (Vite SPA) | [https://selftrackr.vercel.app](https://selftrackr.vercel.app) | 🟢 Live |
| **Backend API** | Railway (Node/Express) | [https://selftrackr-production.up.railway.app](https://selftrackr-production.up.railway.app) | 🟢 Live |
| **Database** | Supabase PostgreSQL | Session Pooler (Dedicated SSL) | 🟢 Active |

---

## ✨ Key Features

### 📅 1. Daily Planning & Time-Boxed Execution
- **Strict Time Limits**: Tasks require planned estimates between 1 minute and 24 hours (1440 minutes) to prevent unrealistic scheduling.
- **Granular Status**: `pending` $\rightarrow$ `partial` (with slider %) $\rightarrow$ `completed` / `not_completed`.
- **Flexible Horizon**: Edit today, adjust yesterday (grace period), and plan up to 6 days in advance.
- **One-Click Rollover**: Copy or append unfinished tasks from any day to target dates without retyping.

### 🔥 2. 365-Day Flame Heatmap
- **Rolling 1-Year Window**: Displays the exact 365-day trajectory up to today, automatically dropping off days beyond the one-year mark.
- **Timezone Precision**: Aligned dynamically with user IANA timezones (e.g., `Asia/Kolkata`, `America/New_York`) to avoid UTC day-shift errors.
- **Live Flame Burner**: Days with **10+ completed deep-work hours** ignite with an animated, realistic SVG burning flame.
- **Streak Engine**: Tracks current consecutive streaks, longest streaks, and total career hours.

### 🏆 3. Group Challenges & Accountability
- **Public & Private Modes**: Organize community sprints or private peer cohorts with custom join codes.
- **Day-by-Day Roadmaps**: Configure daily topics, reference resource links, announcements, and suggested task durations.
- **Daily Check-Ins**: Participants check in each day, submitting reflection notes and duration proofs.
- **Challenge Leaderboards**: Real-time ranking of participants by challenge completion rate and check-in consistency.

### 📊 4. 100% Authentic Leaderboards
- Zero simulated or hardcoded records.
- Ranks active users globally by total completed hours, current streak, and discipline index.
- Live visitor and active user telemetry.

### 🎨 5. Share Card Studio
- Turn daily milestones and streaks into social assets.
- Customizable dark/gradient themes, badge highlights, and stats layouts.
- Instant PNG generation and clipboard copy for Twitter/X, LinkedIn, and Discord.

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Build Tool**: [Vite 5](https://vitejs.dev/)
- **Styling**: [Tailwind CSS 3](https://tailwindcss.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Rendering & Canvas**: HTML5 Canvas & SVG animation pipeline
- **Hosting**: [Vercel](https://vercel.com/)

### Backend
- **Runtime**: [Node.js 22](https://nodejs.org/) (ES Modules)
- **Framework**: [Express 4](https://expressjs.com/) + [TypeScript](https://www.typescriptlang.org/)
- **Database Client**: `pg` (PostgreSQL client with connection pooling)
- **Security**: [Helmet](https://helmetjs.github.io/), [CORS](https://expressjs.com/en/resources/middleware/cors.html), [express-rate-limit](https://github.com/express-rate-limit/express-rate-limit)
- **Auth**: JWT (`jsonwebtoken`) + [bcryptjs](https://github.com/dcodeIO/bcrypt.js) password hashing
- **Validation**: [Zod](https://zod.dev/)
- **Hosting**: [Railway](https://railway.com/)

### Database & Infrastructure
- **Database**: [Supabase PostgreSQL](https://supabase.com/)
- **Connection**: Supabase Session Pooler with SSL verification
- **Migrations**: Automated, non-destructive startup schema migrations

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend (Vercel)"]
        UI["React 18 + Vite SPA"]
        API_HELPER["Centralized API Client (api / apiCall)"]
        UI --> API_HELPER
    end

    subgraph Server["Backend API (Railway)"]
        EXPRESS["Express Router & Middleware"]
        AUTH_MW["JWT Auth Middleware"]
        RATE["Rate Limiter & Helmet"]
        MIGRATE["Startup Migration Engine"]
        
        EXPRESS --> RATE
        EXPRESS --> AUTH_MW
        EXPRESS --> MIGRATE
    end

    subgraph Database["Database (Supabase)"]
        POOL["PostgreSQL Session Pooler"]
        TABLES["users | profiles | daily_plans | tasks\nchallenges | challenge_days | checkins"]
        POOL --> TABLES
    end

    API_HELPER -- "HTTPS / JSON (VITE_API_URL)" --> EXPRESS
    EXPRESS -- "Pooled TCP (DATABASE_URL + SSL)" --> POOL
```

---

## 📁 Repository Structure

```text
Selftrackr/
├── client/                     # Frontend React + Vite application
│   ├── public/                 # Static assets & banners
│   ├── src/
│   │   ├── components/         # ChallengesPage, ShareCardStudio, Heatmap
│   │   ├── types/              # TypeScript interface declarations
│   │   ├── App.tsx             # Main dashboard, router & API client
│   │   ├── main.tsx            # React DOM bootstrap
│   │   └── challenges.css      # Custom keyframe animations (flame, glow)
│   ├── index.html              # HTML shell
│   ├── tailwind.config.js      # Tailwind design system tokens
│   ├── vite.config.ts          # Vite build config & dev proxy
│   └── vercel.json             # Vercel SPA rewrite rules
├── server/                     # Backend Express + TypeScript API
│   ├── migrations/             # Non-destructive SQL migration scripts
│   │   ├── 001_initial.sql     # Users, profiles, daily plans, tasks
│   │   ├── 002_task_limits.sql # Task duration constraints (1-1440 min)
│   │   └── 003_challenges.sql  # Cohort challenges, check-ins, days
│   ├── src/
│   │   ├── middleware/         # auth.ts, errors.ts
│   │   ├── routes/             # auth, profiles, plans, stats, challenges
│   │   ├── utils/              # challengeUtils.ts
│   │   ├── app.ts              # Express configuration & CORS
│   │   ├── config.ts           # Env assertion & validation
│   │   ├── db.ts               # PostgreSQL connection pool
│   │   ├── index.ts            # Entrypoint & startup migration runner
│   │   └── migrate.ts          # Migration executor
│   ├── railway.json            # Railway deployment configuration
│   └── tsconfig.json           # NodeNext TypeScript compilation rules
├── nixpacks.toml               # Nixpacks build definition for Railway
├── package.json                # Root orchestration scripts
├── railway.json                # Root Railway fallback descriptor
└── vercel.json                 # Root Vercel deployment descriptor
```

---

## 💻 Getting Started Locally

### Prerequisites
- **Node.js**: `v20.x` or `v22.x`
- **npm**: `v10.x` or higher
- **PostgreSQL**: Local instance or Supabase account

---

### 1. Clone the Repository

```bash
git clone https://github.com/MdLaraib25/Selftrackr.git
cd Selftrackr
```

---

### 2. Configure the Backend

```bash
cd server
cp .env.example .env
```

Populate `server/.env`:
```env
PORT=3001
NODE_ENV=development
# Supabase PostgreSQL Session Pooler connection string:
DATABASE_URL=postgres://postgres.[YOUR-PROJECT]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?sslmode=require
# At least 32 characters:
JWT_SECRET=your_super_secret_random_key_of_32_characters_minimum
# Allowed client URLs for CORS:
CLIENT_URL=http://localhost:5173
```

Install backend dependencies and build:
```bash
npm install
npm run build
```

Run database migrations:
```bash
npm run db:migrate
```

Start the backend in watch mode:
```bash
npm run dev
# Server running at http://0.0.0.0:3001
```

---

### 3. Configure the Frontend

In a new terminal:
```bash
cd client
cp .env.example .env
```

Populate `client/.env`:
```env
# Leave empty in local development to use Vite's proxy to http://localhost:3001
VITE_API_URL=
```

Install frontend dependencies and start:
```bash
npm install
npm run dev
# Client running at http://localhost:5173
```

---

## 📡 API Reference

All requests and responses use JSON. Authenticated endpoints require the header:
```text
Authorization: Bearer <your-jwt-token>
```

### Authentication (`/api/auth`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Register new account (`fullName`, `username`, `email`, `password`) |
| `POST` | `/api/auth/login` | Sign in with `email` and `password` |
| `GET` | `/api/auth/me` | Retrieve the authenticated user session |

### Profiles & Stats (`/api/profiles`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/profiles/me?timezone=...` | Current user profile, stats, streak, and 365-day timezone heatmap |
| `PATCH` | `/api/profiles/me` | Update bio, profession, target goal, date, and social links |
| `GET` | `/api/profiles/leaderboard` | Global developer leaderboard sorted by hours and streaks |
| `GET` | `/api/profiles/:username` | Public developer profile and consistency stats |

### Daily Plans & Tasks (`/api/plans`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/plans/:date` | Fetch plan and tasks for a given date (`YYYY-MM-DD`) |
| `PATCH` | `/api/plans/:date` | Rename plan title |
| `DELETE` | `/api/plans/:date` | Delete a day plan and all associated tasks |
| `POST` | `/api/plans/:date/tasks` | Add task (`title`, `estimatedMinutes` [1–1440], `notes`) |
| `PATCH` | `/api/plans/tasks/:taskId` | Update status (`pending`, `partial`, `completed`), duration, order |
| `DELETE` | `/api/plans/tasks/:taskId` | Remove task |
| `POST` | `/api/plans/:date/copy` | Rollover tasks to a target date (`append` / `replace`) |

### Challenges (`/api/challenges`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/challenges` | List available public challenges and active user enrollments |
| `POST` | `/api/challenges` | Create a new challenge (`title`, `durationDays`, `visibility`) |
| `GET` | `/api/challenges/:id` | Challenge roadmap, days, announcements, and tasks |
| `POST` | `/api/challenges/join` | Join via unique join code |
| `POST` | `/api/challenges/:id/days/:dayNum/checkin` | Submit daily milestone check-in |

### System Health
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Check API server and PostgreSQL pool health status |

---

## 🌐 Production Deployment

### 1. Backend on Railway
1. Create a project in [Railway](https://railway.com/) and connect your GitHub repository.
2. In **Service Settings**:
   - **Root Directory**: `server`
   - **Build Command**: `npm run build`
   - **Start Command**: `npm start`
3. Add **Environment Variables**:
   ```env
   NODE_ENV=production
   PORT=3001
   DATABASE_URL=[Supabase Session Pooler URL]
   JWT_SECRET=[32+ characters secret]
   CLIENT_URL=https://selftrackr.vercel.app
   ```
4. Copy the assigned Railway domain (e.g. `https://selftrackr-production.up.railway.app`).

### 2. Frontend on Vercel
1. Import the repository in [Vercel](https://vercel.com/).
2. In **Project Settings**:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `client` *(or repository root using the included `vercel.json`)*
3. Add **Environment Variables**:
   ```env
   VITE_API_URL=https://selftrackr-production.up.railway.app
   ```
4. Deploy. Vercel automatically compiles the SPA with client rewrites to `/index.html`.

---

## 🔒 Security & Performance Features

- **Rate Limiting**: Protects against brute-force attacks on `/api/auth` (stricter limit) and general `/api` endpoints.
- **Secure Headers**: Enforced via `helmet` to mitigate XSS, clickjacking, and MIME-sniffing.
- **CORS Protection**: Origin-checked middleware permitting only configured production domains and Vercel branch previews.
- **Connection Pooling**: Handled gracefully with PostgreSQL connection pooling, statement timeout boundaries, and automated reconnection recovery.
- **Zero Sensitive Data Exposure**: Password hashes use high-workfactor bcrypt; database credentials are kept strictly server-side.

---

## 👨‍💻 Author

Created with passion by **Md Laraib Alam**

- **GitHub**: [@MdLaraib25](https://github.com/MdLaraib25)
- **Live Platform**: [selftrackr.vercel.app](https://selftrackr.vercel.app)

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
