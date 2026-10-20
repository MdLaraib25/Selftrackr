# Selftrackr API

## Connect Supabase and run locally

1. Run `npm install` in this folder.
2. In Supabase, open your project, select **Connect**, and copy the **Session pooler** connection string. Replace the `DATABASE_URL` example in `.env` with that full string. Keep `sslmode=require`; URL-encode special characters in the database password.
3. Copy `.env.example` to `.env`. Generate a private JWT secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and put the output in `JWT_SECRET`.
4. Run `npm run db:migrate` to apply all pending migrations in Supabase.
5. Run `npm run dev` to start the API at `http://localhost:3001`.

Keep `.env` private. The backend connects directly to Supabase Postgres, so it does not need a Supabase service-role key or anon key. Email/password authentication is handled by this Express API.

## API

All dates use `YYYY-MM-DD`. Send the returned access token as `Authorization: Bearer <token>` for protected routes.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create account with `fullName`, `username`, `email`, `password` |
| `POST` | `/api/auth/login` | Sign in with `email` and `password` |
| `GET` | `/api/auth/me` | Get the signed-in account |
| `GET` | `/api/profiles/me?timezone=Asia/Kolkata` | Get profile, completed hours, streak, goal date, and 365-day heatmap aligned to the requested IANA timezone |
| `PATCH` | `/api/profiles/me` | Update profile, goal, or social links |
| `GET` | `/api/plans/:date` | Get a day's plan and tasks |
| `PATCH` | `/api/plans/:date` | Rename a plan with `{ "title": "..." }` |
| `DELETE` | `/api/plans/:date` | Delete a plan and its tasks |
| `POST` | `/api/plans/:date/tasks` | Add a task with `title`, required `estimatedMinutes` (1–1440), and optional `notes` |
| `PATCH` | `/api/plans/tasks/:taskId` | Edit task, status, progress, duration, or order |
| `DELETE` | `/api/plans/tasks/:taskId` | Delete a task |
| `POST` | `/api/plans/:date/copy` | Copy tasks to `{ "targetDate": "YYYY-MM-DD", "mode": "append" }` |

Plans can be changed through the day after their date and up to six days ahead. Older plans are read-only. Task status is `pending`, `partial`, `completed`, or `not_completed`.
