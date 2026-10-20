import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError, parseBody } from '../middleware/errors.js';

const router = Router();
const usernameSchema = z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/);
const calendarDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
});
const socialLinkSchema = z.string().trim().max(300).transform((value) => {
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  return `https://${value}`;
}).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}, 'Social links must use HTTP or HTTPS.');
const profileUpdateSchema = z.object({
  username: usernameSchema.transform((value) => value.toLowerCase()).optional(),
  fullName: z.string().trim().min(1).max(100).optional(),
  bio: z.string().trim().max(500).optional(),
  profession: z.string().trim().max(100).optional(),
  goal: z.string().trim().max(500).optional(),
  goalTargetDate: calendarDateSchema.nullable().optional(),
  socialLinks: z.record(z.string(), socialLinkSchema).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'Provide at least one profile field.');

function dateOffset(date: string, offset: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

function normalizeTimeZone(value: unknown): string {
  if (typeof value !== 'string' || value.length > 100) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return value;
  } catch {
    return 'UTC';
  }
}

async function getStats(userId: string, timeZone: string) {
  const [todayResult, lifetimeResult, daysResult] = await Promise.all([
    pool.query<{
      today: string;
      goal_target_date: string | null;
      goal_start_date: string | null;
      days_remaining: number | null;
      days_elapsed: number | null;
      total_goal_days: number | null;
    }>(
      `SELECT (NOW() AT TIME ZONE $2)::date::text AS today,
              goal_target_date::text AS goal_target_date,
              created_at::date::text AS goal_start_date,
              goal_target_date - (NOW() AT TIME ZONE $2)::date AS days_remaining,
              (NOW() AT TIME ZONE $2)::date - created_at::date AS days_elapsed,
              CASE 
                WHEN goal_target_date IS NOT NULL AND goal_target_date > created_at::date 
                THEN goal_target_date - created_at::date 
                ELSE NULL 
              END AS total_goal_days
         FROM profiles WHERE user_id = $1`, [userId, timeZone]),
    pool.query<{ minutes: string | null }>(
      `SELECT COALESCE(SUM(CASE
                WHEN t.status = 'completed' THEN COALESCE(t.actual_minutes, t.estimated_minutes, 0)
                WHEN t.status = 'partial' THEN COALESCE(t.actual_minutes, ROUND(t.estimated_minutes * t.progress_percent / 100.0)::integer, 0)
                ELSE 0
              END), 0)::text AS minutes
         FROM tasks t JOIN daily_plans p ON p.id = t.plan_id
        WHERE p.user_id = $1 AND t.status IN ('completed', 'partial')`, [userId]),
    pool.query<{ day: string; minutes: string; active_tasks: string }>(
      `SELECT p.plan_date::text AS day,
              COALESCE(SUM(CASE
                WHEN t.status = 'completed' THEN COALESCE(t.actual_minutes, t.estimated_minutes, 0)
                ELSE COALESCE(t.actual_minutes, ROUND(t.estimated_minutes * t.progress_percent / 100.0)::integer, 0)
              END), 0)::text AS minutes,
              COUNT(*)::text AS active_tasks
         FROM daily_plans p JOIN tasks t ON t.plan_id = p.id
        WHERE p.user_id = $1 AND t.status IN ('completed', 'partial')
          AND p.plan_date >= (NOW() AT TIME ZONE $2)::date - 364
        GROUP BY p.plan_date ORDER BY p.plan_date`, [userId, timeZone]),
  ]);

  const today = todayResult.rows[0];
  if (!today) throw new HttpError(404, 'Profile not found.');
  const activity = new Map(daysResult.rows.map((row) => [row.day, {
    minutes: Number(row.minutes),
    activeTasks: Number(row.active_tasks),
  }]));

  let currentStreak = 0;
  let streakDate = activity.has(today.today) ? today.today : dateOffset(today.today, -1);
  while (activity.has(streakDate)) {
    currentStreak += 1;
    streakDate = dateOffset(streakDate, -1);
  }

  const heatmap = Array.from({ length: 365 }, (_unused, index) => {
    const date = dateOffset(today.today, index - 364);
    const day = activity.get(date);
    return {
      date,
      activeTasks: day?.activeTasks ?? 0,
      completedMinutes: day?.minutes ?? 0,
      highProductivity: (day?.minutes ?? 0) >= 600,
    };
  });

  const totalCompletedMinutes = Number(lifetimeResult.rows[0]?.minutes ?? 0);
  const goalDaysRemaining = today.days_remaining != null ? Number(today.days_remaining) : null;
  const goalDaysElapsed = today.days_elapsed != null ? Math.max(0, Number(today.days_elapsed)) : 0;
  const goalTotalDays = today.total_goal_days != null ? Number(today.total_goal_days) : null;
  let goalProgressPct = 0;
  if (goalTotalDays && goalTotalDays > 0) {
    goalProgressPct = Math.min(100, Math.max(0, Math.round((goalDaysElapsed / goalTotalDays) * 100)));
  } else if (goalDaysRemaining != null && goalDaysRemaining <= 0) {
    goalProgressPct = 100;
  }

  return {
    totalCompletedMinutes,
    totalCompletedHours: Math.round((totalCompletedMinutes / 60) * 10) / 10,
    currentStreak,
    todayActive: (activity.get(today.today)?.activeTasks ?? 0) > 0,
    heatmap,
    goalDaysRemaining,
    goalDaysElapsed,
    goalTotalDays,
    goalStartDate: today.goal_start_date ?? null,
    goalProgressPct,
  };
}

router.get('/leaderboard', asyncHandler(async (_request, response) => {
  const query = `
    SELECT 
      p.user_id,
      p.username,
      p.full_name,
      p.profession,
      COALESCE(SUM(
        CASE 
          WHEN t.status = 'completed' THEN COALESCE(t.actual_minutes, t.estimated_minutes, 0)
          WHEN t.status = 'partial' THEN COALESCE(t.actual_minutes, ROUND(t.estimated_minutes * COALESCE(t.progress_percent, 50) / 100.0)::integer, 0)
          ELSE 0
        END
      ), 0)::integer AS total_minutes,
      COUNT(CASE WHEN t.status IN ('completed', 'partial') THEN 1 END)::integer AS completed_tasks
    FROM profiles p
    JOIN daily_plans dp ON dp.user_id = p.user_id AND dp.plan_date >= (CURRENT_DATE - INTERVAL '7 days')
    JOIN tasks t ON t.plan_id = dp.id AND t.status IN ('completed', 'partial')
    GROUP BY p.user_id, p.username, p.full_name, p.profession
    HAVING COALESCE(SUM(
      CASE 
        WHEN t.status = 'completed' THEN COALESCE(t.actual_minutes, t.estimated_minutes, 0)
        WHEN t.status = 'partial' THEN COALESCE(t.actual_minutes, ROUND(t.estimated_minutes * COALESCE(t.progress_percent, 50) / 100.0)::integer, 0)
        ELSE 0
      END
    ), 0) > 0
    ORDER BY total_minutes DESC, completed_tasks DESC
    LIMIT 10
  `;
  const result = await pool.query(query);

  if (result.rows.length === 0) {
    return response.json({ leaderboard: [] });
  }

  // Calculate real streak for the active leaders
  const userIds = result.rows.map((r) => r.user_id);
  const activeDaysResult = await pool.query<{ user_id: string; plan_date: string }>(
    `SELECT dp.user_id, dp.plan_date::text AS plan_date
       FROM daily_plans dp
       JOIN tasks t ON t.plan_id = dp.id AND t.status IN ('completed', 'partial')
      WHERE dp.user_id = ANY($1)
      GROUP BY dp.user_id, dp.plan_date
      ORDER BY dp.plan_date DESC`,
    [userIds],
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const userActiveDates = new Map<string, Set<string>>();
  for (const row of activeDaysResult.rows) {
    let dates = userActiveDates.get(row.user_id);
    if (!dates) {
      dates = new Set();
      userActiveDates.set(row.user_id, dates);
    }
    dates.add(row.plan_date);
  }

  const leaders = result.rows.map((row, idx) => {
    const dates = userActiveDates.get(row.user_id) || new Set();
    let streak = 0;
    let checkDate = dates.has(todayStr) ? todayStr : dateOffset(todayStr, -1);
    while (dates.has(checkDate)) {
      streak += 1;
      checkDate = dateOffset(checkDate, -1);
    }

    return {
      rank: idx + 1,
      userId: row.user_id,
      username: row.username,
      fullName: row.full_name || row.username,
      profession: row.profession || 'Productive Builder',
      totalHours: Math.round((Number(row.total_minutes) / 60) * 10) / 10,
      completedTasks: Number(row.completed_tasks),
      streak,
    };
  });

  response.json({ leaderboard: leaders });
}));

router.get('/me', requireAuth, asyncHandler(async (request, response) => {
  const result = await pool.query(
    `SELECT username, full_name, bio, profession, goal,
            goal_target_date::text AS goal_target_date, social_links
       FROM profiles WHERE user_id = $1`,
    [request.userId],
  );
  const profile = result.rows[0];
  if (!profile) throw new HttpError(404, 'Profile not found.');
  const timeZone = normalizeTimeZone(request.query.timezone);
  response.json({ profile, stats: await getStats(request.userId!, timeZone) });
}));

router.patch('/me', requireAuth, asyncHandler(async (request, response) => {
  const input = parseBody(profileUpdateSchema, request.body);
  const fields: Record<string, unknown> = {};
  const columns: Record<keyof typeof input, string> = {
    username: 'username',
    fullName: 'full_name',
    bio: 'bio',
    profession: 'profession',
    goal: 'goal',
    goalTargetDate: 'goal_target_date',
    socialLinks: 'social_links',
  };

  for (const [key, value] of Object.entries(input)) {
    fields[columns[key as keyof typeof input]] = value;
  }
  const entries = Object.entries(fields);
  const assignments = entries.map(([column], index) => `${column} = $${index + 2}`);
  const values = entries.map(([, value]) => value);
  const result = await pool.query(
    `UPDATE profiles SET ${assignments.join(', ')}, updated_at = NOW()
      WHERE user_id = $1
      RETURNING username, full_name, bio, profession, goal,
                goal_target_date::text AS goal_target_date, social_links`,
    [request.userId, ...values],
  );
  if (!result.rowCount) throw new HttpError(404, 'Profile not found.');
  response.json({ profile: result.rows[0] });
}));

export default router;
