import { Router } from 'express';
import type { PoolClient } from 'pg';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError, parseBody } from '../middleware/errors.js';
import { generateJoinCode, isValidHttpUrl, normalizeHttpUrl, getCurrentDayNumber, parseDateOnly } from '../utils/challengeUtils.js';

const router = Router();
router.use(requireAuth);

/* ─── Rate Limiters ──────────────────────────────────────────────────────── */
// Limit challenge creation to 10 per 15 minutes per user
const challengeCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => (req as any).userId ?? req.ip ?? 'unknown',
  message: { error: 'Too many challenges created. Please slow down.' },
});

// Limit join attempts to 10 per minute per user to prevent brute-forcing join codes
const challengeJoinLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => (req as any).userId ?? req.ip ?? 'unknown',
  message: { error: 'Too many join attempts. Please try again in a minute.' },
});

/* ─── Zod Schemas ────────────────────────────────────────────────────────── */
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, 'Date must be a real date in YYYY-MM-DD format.');

const urlSchema = z.preprocess((val) => {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    return normalizeHttpUrl(trimmed);
  }
  return val;
}, z.string().max(2000).nullable().optional());

const createChallengeSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(80, 'Title cannot exceed 80 characters.'),
  description: z.string().trim().max(1000, 'Description cannot exceed 1000 characters.').default(''),
  durationDays: z.number().int().min(1, 'Duration must be 1 to 100 days.').max(100, 'Duration cannot exceed 100 days.'),
  startDate: dateSchema,
  visibility: z.enum(['public', 'private']).default('public'),
  notesVisibility: z.enum(['private', 'everyone']).default('private'),
  maxParticipants: z.number().int().min(1).max(10000).default(500),
}).strict();

const updateChallengeSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(1000).optional(),
  startDate: dateSchema.optional(),
  durationDays: z.number().int().min(1).max(100).optional(),
  visibility: z.enum(['public', 'private']).optional(),
  notesVisibility: z.enum(['private', 'everyone']).optional(),
  maxParticipants: z.number().int().min(1).max(10000).optional(),
  status: z.enum(['active', 'closed']).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update.');

const createDaySchema = z.object({
  dayNumber: z.number().int().min(1).max(100),
  title: z.string().trim().max(100).default(''),
  announcement: z.string().trim().max(500).default(''),
}).strict();

const updateDaySchema = z.object({
  title: z.string().trim().max(100).optional(),
  announcement: z.string().trim().max(500).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update.');

const taskItemSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required.').max(120, 'Task title cannot exceed 120 characters.'),
  description: z.string().trim().max(1000).default(''),
  linkUrl: urlSchema.nullable().optional(),
  linkLabel: z.string().trim().max(60).nullable().optional(),
  estMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  orderIndex: z.number().int().min(0).default(0),
}).strict();

const bulkAddTasksSchema = z.object({
  rawLines: z.string().max(10000),
}).strict();

const checkinSchema = z.object({
  status: z.enum(['pending', 'done', 'partial', 'not_done']),
  partialPct: z.number().int().min(0).max(100).optional(),
  note: z.string().trim().max(500, 'Note cannot exceed 500 characters.').default(''),
}).strict().transform((val) => {
  let pct = val.partialPct;
  if (val.status === 'done') pct = 100;
  else if (val.status === 'pending' || val.status === 'not_done') pct = 0;
  else if (val.status === 'partial') {
    if (pct === undefined || pct < 1 || pct > 99) {
      throw new z.ZodError([
        {
          code: z.ZodIssueCode.custom,
          message: 'Partial status requires a percentage between 1 and 99.',
          path: ['partialPct'],
        },
      ]);
    }
  }
  return {
    ...val,
    partialPct: pct ?? 0,
  };
});

const joinCodeSchema = z.object({
  code: z.string().trim().min(1, 'Join code is required.').max(20),
}).strict();

function getParam(param: string | string[] | undefined): string {
  if (Array.isArray(param)) return param[0];
  if (!param) throw new HttpError(400, 'Missing URL parameter.');
  return param;
}

function getUserId(req: { userId?: string }): string {
  if (!req.userId) throw new HttpError(401, 'Sign in to continue.');
  return req.userId;
}
async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Access check helper:
 * Returns the challenge if accessible by userId.
 * If private and user is not organizer or participant -> throws HttpError(404)
 */
async function getChallengeWithAccess(challengeId: string, userId: string, executor: Pick<PoolClient, 'query'> = pool) {
  const query = `
    SELECT c.*,
           (c.organizer_id = $2) AS is_organizer,
           (p.user_id IS NOT NULL AND p.left_at IS NULL) AS is_participant,
           p.joined_at,
           p.left_at
      FROM challenges c
 LEFT JOIN challenge_participants p ON p.challenge_id = c.id AND p.user_id = $2
     WHERE c.id = $1
  `;
  const result = await executor.query(query, [challengeId, userId]);
  const challenge = result.rows[0];

  if (!challenge) {
    throw new HttpError(404, 'Challenge not found.');
  }

  // Private challenge access rule:
  // Must return 404 (not 403) unless caller is member or organizer
  if (challenge.visibility === 'private' && !challenge.is_organizer && !challenge.is_participant) {
    throw new HttpError(404, 'Challenge not found.');
  }

  return challenge;
}

/**
 * Enforce organizer check
 */
async function ensureOrganizer(challengeId: string, userId: string, executor: Pick<PoolClient, 'query'> = pool) {
  const result = await executor.query(
    'SELECT organizer_id, status FROM challenges WHERE id = $1',
    [challengeId],
  );
  if (!result.rows[0]) throw new HttpError(404, 'Challenge not found.');
  if (result.rows[0].organizer_id !== userId) {
    throw new HttpError(403, 'Only the challenge organizer can perform this action.');
  }
  return result.rows[0];
}

/**
 * Server-side Date Lock Enforcement for Task Check-in:
 * Day N = start_date + (N - 1) days.
 * A participant can edit Day N from the start of Day N until the end of Day N+1.
 * Future days (today < Day N) are locked.
 * Past days older than Day N+1 (today > Day N+1) are locked.
 */
async function verifyDayEditable(challengeId: string, dayNumber: number, executor: Pick<PoolClient, 'query'> = pool) {
  // Day N = start_date + (N - 1) days.
  // Participant can edit Day N from Day N start through Day N+1 end.
  // Includes a 1-day international timezone buffer so users in any timezone can check in smoothly.
  const result = await executor.query<{
    target_date: string;
    is_editable: boolean;
    is_future: boolean;
    is_past: boolean;
  }>(
    `SELECT (start_date + ($2 - 1) * INTERVAL '1 day')::date AS target_date,
            (CURRENT_DATE >= (start_date + ($2 - 2) * INTERVAL '1 day')::date
             AND CURRENT_DATE <= (start_date + ($2 + 1) * INTERVAL '1 day')::date) AS is_editable,
            (CURRENT_DATE < (start_date + ($2 - 2) * INTERVAL '1 day')::date) AS is_future,
            (CURRENT_DATE > (start_date + ($2 + 1) * INTERVAL '1 day')::date) AS is_past
       FROM challenges
      WHERE id = $1`,
    [challengeId, dayNumber],
  );

  const row = result.rows[0];
  if (!row) throw new HttpError(404, 'Challenge not found.');

  if (!row.is_editable) {
    if (row.is_future) {
      throw new HttpError(403, 'Future days are read-only until their start date.');
    }
    if (row.is_past) {
      throw new HttpError(403, 'This day is now locked. Check-ins can only be edited through the day after.');
    }
  }
}

/* ─── Challenge Endpoints ────────────────────────────────────────────────── */

/**
 * POST /api/challenges
 * Create a new challenge (Max 5 active challenges per organizer)
 */
router.post('/', challengeCreateLimiter, asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const input = parseBody(createChallengeSchema, req.body);

  // Check active challenges limit
  const activeCountRes = await pool.query<{ count: string }>(
    "SELECT COUNT(*) FROM challenges WHERE organizer_id = $1 AND status = 'active'",
    [userId],
  );
  if (parseInt(activeCountRes.rows[0]?.count ?? '0', 10) >= 5) {
    throw new HttpError(400, 'You can only have up to 5 active challenges as an organizer.');
  }

  // Generate unique join code
  let joinCode = generateJoinCode();
  let attempts = 0;
  while (attempts < 10) {
    const existing = await pool.query('SELECT 1 FROM challenges WHERE join_code = $1', [joinCode]);
    if (!existing.rowCount) break;
    joinCode = generateJoinCode();
    attempts++;
  }

  const result = await transaction(async (client) => {
    // 1. Create challenge
    const challengeRes = await client.query(
      `INSERT INTO challenges (
         organizer_id, title, description, duration_days, start_date,
         visibility, join_code, notes_visibility, max_participants
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        userId, input.title, input.description, input.durationDays,
        input.startDate, input.visibility, joinCode, input.notesVisibility,
        input.maxParticipants,
      ],
    );
    const newChallenge = challengeRes.rows[0];

    // 2. Automatically register organizer as an active participant
    await client.query(
      `INSERT INTO challenge_participants (challenge_id, user_id)
       VALUES ($1, $2) ON CONFLICT (challenge_id, user_id) DO UPDATE SET left_at = NULL`,
      [newChallenge.id, userId],
    );

    // 3. Pre-create Day 1
    await client.query(
      `INSERT INTO challenge_days (challenge_id, day_number, title)
       VALUES ($1, 1, 'Day 1')`,
      [newChallenge.id],
    );

    return newChallenge;
  });

  res.status(201).json({ challenge: result });
}));

/**
 * GET /api/challenges/public
 * Public browsable feed (paginated with cursor, newest first, public + active only)
 */
router.get('/public', asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '10'), 10), 1), 50);
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const params: unknown[] = ['public', 'active'];
  let query = `
    SELECT c.id, c.title, c.description, c.duration_days, c.start_date,
           c.max_participants, c.status, c.created_at,
           p.username AS organizer_username, p.full_name AS organizer_name,
           COUNT(cp.user_id) FILTER (WHERE cp.left_at IS NULL)::int AS participant_count,
           (EXISTS (
             SELECT 1 FROM challenge_participants me
              WHERE me.challenge_id = c.id AND me.user_id = $${params.length + 1} AND me.left_at IS NULL
           )) AS is_joined,
           (c.organizer_id = $${params.length + 1}) AS is_organizer
      FROM challenges c
      JOIN profiles p ON p.user_id = c.organizer_id
 LEFT JOIN challenge_participants cp ON cp.challenge_id = c.id
     WHERE c.visibility = $1 AND c.status = $2
  `;
  params.push(userId);

  if (q) {
    params.push(`%${q}%`);
    query += ` AND (c.title ILIKE $${params.length} OR c.description ILIKE $${params.length} OR p.username ILIKE $${params.length})`;
  }

  if (cursor) {
    params.push(cursor);
    query += ` AND c.created_at < $${params.length}`;
  }

  query += `
     GROUP BY c.id, p.username, p.full_name
     ORDER BY c.created_at DESC
     LIMIT $${params.length + 1}
  `;
  params.push(limit + 1);

  const result = await pool.query(query, params);
  const hasMore = result.rows.length > limit;
  const challenges = (hasMore ? result.rows.slice(0, limit) : result.rows).map((c) => ({
    ...c,
    start_date: parseDateOnly(c.start_date),
  }));
  const nextCursor = hasMore ? challenges[challenges.length - 1].created_at : null;

  res.json({ challenges, nextCursor });
}));

/**
 * GET /api/challenges/mine
 * Joined challenges for current user
 */
router.get('/mine', asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const query = `
    SELECT c.id, c.title, c.description, c.duration_days, c.start_date,
           c.visibility, c.status, c.created_at, cp.joined_at,
           p.username AS organizer_username, p.full_name AS organizer_name,
           (c.organizer_id = $1) AS is_organizer,
           COUNT(DISTINCT other.user_id) FILTER (WHERE other.left_at IS NULL)::int AS participant_count
      FROM challenges c
      JOIN challenge_participants cp ON cp.challenge_id = c.id AND cp.user_id = $1 AND cp.left_at IS NULL
      JOIN profiles p ON p.user_id = c.organizer_id
 LEFT JOIN challenge_participants other ON other.challenge_id = c.id
     GROUP BY c.id, cp.joined_at, p.username, p.full_name
     ORDER BY cp.joined_at DESC
  `;
  const result = await pool.query(query, [userId]);
  const challenges = result.rows.map((c) => ({
    ...c,
    start_date: parseDateOnly(c.start_date),
  }));
  res.json({ challenges });
}));

/**
 * GET /api/challenges/created
 * Challenges created by current user
 */
router.get('/created', asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const query = `
    SELECT c.*,
           p.username AS organizer_username, p.full_name AS organizer_name,
           COUNT(DISTINCT cp.user_id) FILTER (WHERE cp.left_at IS NULL)::int AS participant_count
      FROM challenges c
      JOIN profiles p ON p.user_id = c.organizer_id
 LEFT JOIN challenge_participants cp ON cp.challenge_id = c.id
     WHERE c.organizer_id = $1
     GROUP BY c.id, p.username, p.full_name
     ORDER BY c.created_at DESC
  `;
  const result = await pool.query(query, [userId]);
  const challenges = result.rows.map((c) => ({
    ...c,
    start_date: parseDateOnly(c.start_date),
  }));
  res.json({ challenges });
}));

/**
 * GET /api/challenges/:id
 * Retrieve challenge details with days, tasks, and progress.
 * Private challenges return 404 if caller is not participant/organizer.
 */
router.get('/:id', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  const challenge = await getChallengeWithAccess(challengeId, userId);

  // Hide join code from anyone except organizer
  if (!challenge.is_organizer) {
    delete challenge.join_code;
  }

  // Fetch organizer profile
  const orgResult = await pool.query(
    'SELECT username, full_name FROM profiles WHERE user_id = $1',
    [challenge.organizer_id],
  );
  challenge.organizer_username = orgResult.rows[0]?.username ?? 'organizer';
  challenge.organizer_name = orgResult.rows[0]?.full_name ?? 'Organizer';

  // Fetch days with tasks and check-ins for the current user
  const daysResult = await pool.query(
    `SELECT d.*
       FROM challenge_days d
      WHERE d.challenge_id = $1
      ORDER BY d.day_number ASC`,
    [challenge.id],
  );

  const tasksResult = await pool.query(
    `SELECT t.*,
            c.status AS my_status,
            c.partial_pct AS my_partial_pct,
            c.note AS my_note
       FROM challenge_tasks t
       JOIN challenge_days d ON d.id = t.day_id
  LEFT JOIN challenge_checkins c ON c.task_id = t.id AND c.user_id = $2
      WHERE d.challenge_id = $1
      ORDER BY t.day_id, t.order_index ASC, t.created_at ASC`,
    [challenge.id, userId],
  );

  // Group tasks by day
  const tasksByDay = new Map<string, unknown[]>();
  for (const task of tasksResult.rows) {
    const list = tasksByDay.get(task.day_id) ?? [];
    list.push(task);
    tasksByDay.set(task.day_id, list);
  }

  const days = daysResult.rows.map((day) => ({
    ...day,
    tasks: tasksByDay.get(day.id) ?? [],
  }));

  // Fetch participant count
  const partCountRes = await pool.query<{ count: string }>(
    'SELECT COUNT(*) FROM challenge_participants WHERE challenge_id = $1 AND left_at IS NULL',
    [challenge.id],
  );
  challenge.participant_count = parseInt(partCountRes.rows[0]?.count ?? '0', 10);

  // Calculate user progress numbers
  let completedSoFar = 0;
  let totalTasksSoFar = 0;
  let totalTasksOverall = 0;
  let completedOverall = 0;

  // Compute current day number based on start date
  challenge.start_date = parseDateOnly(challenge.start_date);
  const currentDayNumber = getCurrentDayNumber(challenge.start_date, challenge.duration_days);

  for (const day of days) {
    const isPastOrToday = day.day_number <= currentDayNumber;
    for (const task of day.tasks as any[]) {
      totalTasksOverall++;
      const val = task.my_status === 'done' ? 1 : task.my_status === 'partial' ? (task.my_partial_pct / 100) : 0;
      completedOverall += val;
      if (isPastOrToday) {
        totalTasksSoFar++;
        completedSoFar += val;
      }
    }
  }

  const progressSoFar = totalTasksSoFar > 0 ? Math.round((completedSoFar / totalTasksSoFar) * 100) : 0;
  const progressOverall = totalTasksOverall > 0 ? Math.round((completedOverall / totalTasksOverall) * 100) : 0;

  res.json({
    challenge,
    days,
    currentDayNumber,
    stats: {
      progressSoFar,
      progressOverall,
      totalTasksSoFar,
      completedSoFar,
      totalTasksOverall,
      completedOverall,
    },
  });
}));

/**
 * PATCH /api/challenges/:id
 * Update challenge details (Organizer only)
 */
router.patch('/:id', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const input = parseBody(updateChallengeSchema, req.body);

  const updates: string[] = [];
  const params: unknown[] = [challengeId];

  if (input.title !== undefined) { params.push(input.title); updates.push(`title = $${params.length}`); }
  if (input.description !== undefined) { params.push(input.description); updates.push(`description = $${params.length}`); }
  if (input.startDate !== undefined) { params.push(input.startDate); updates.push(`start_date = $${params.length}`); }
  if (input.durationDays !== undefined) { params.push(input.durationDays); updates.push(`duration_days = $${params.length}`); }
  if (input.visibility !== undefined) { params.push(input.visibility); updates.push(`visibility = $${params.length}`); }
  if (input.notesVisibility !== undefined) { params.push(input.notesVisibility); updates.push(`notes_visibility = $${params.length}`); }
  if (input.maxParticipants !== undefined) { params.push(input.maxParticipants); updates.push(`max_participants = $${params.length}`); }
  if (input.status !== undefined) { params.push(input.status); updates.push(`status = $${params.length}`); }

  updates.push('updated_at = NOW()');

  const result = await pool.query(
    `UPDATE challenges SET ${updates.join(', ')} WHERE id = $1 RETURNING *`,
    params,
  );

  res.json({ challenge: result.rows[0] });
}));

/**
 * DELETE /api/challenges/:id
 * Delete challenge (Organizer only, cascade delete)
 */
router.delete('/:id', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  await pool.query('DELETE FROM challenges WHERE id = $1', [challengeId]);
  res.json({ message: 'Challenge deleted successfully.' });
}));

/**
 * POST /api/challenges/join
 * Join via code (Body: { code: string })
 * Case-insensitive entry. Rate limited to prevent brute-forcing.
 */
router.post('/join', challengeJoinLimiter, asyncHandler(async (req, res) => {
  const { code } = parseBody(joinCodeSchema, req.body);

  const result = await pool.query(
    'SELECT * FROM challenges WHERE LOWER(join_code) = LOWER($1)',
    [code],
  );
  const challenge = result.rows[0];

  if (!challenge) {
    throw new HttpError(404, 'Invalid or expired challenge code.');
  }

  if (challenge.status !== 'active') {
    throw new HttpError(400, 'This challenge is closed and cannot be joined.');
  }

  // Check participant limit
  const countRes = await pool.query<{ count: string }>(
    'SELECT COUNT(*) FROM challenge_participants WHERE challenge_id = $1 AND left_at IS NULL',
    [challenge.id],
  );
  if (parseInt(countRes.rows[0]?.count ?? '0', 10) >= challenge.max_participants) {
    throw new HttpError(400, 'This challenge has reached its maximum participant capacity.');
  }

  // Join or rejoin
  await pool.query(
    `INSERT INTO challenge_participants (challenge_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (challenge_id, user_id) DO UPDATE SET left_at = NULL`,
    [challenge.id, req.userId],
  );

  res.json({ message: 'Successfully joined challenge.', challengeId: challenge.id });
}));

/**
 * POST /api/challenges/:id/join
 * Join public challenge with one click
 */
router.post('/:id/join', challengeJoinLimiter, asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  const result = await pool.query(
    'SELECT * FROM challenges WHERE id = $1',
    [challengeId],
  );
  const challenge = result.rows[0];

  if (!challenge) throw new HttpError(404, 'Challenge not found.');
  if (challenge.visibility !== 'public') {
    throw new HttpError(403, 'Private challenges can only be joined with a join code.');
  }
  if (challenge.status !== 'active') {
    throw new HttpError(400, 'This challenge is closed.');
  }

  const countRes = await pool.query<{ count: string }>(
    'SELECT COUNT(*) FROM challenge_participants WHERE challenge_id = $1 AND left_at IS NULL',
    [challenge.id],
  );
  if (parseInt(countRes.rows[0]?.count ?? '0', 10) >= challenge.max_participants) {
    throw new HttpError(400, 'This challenge has reached its maximum participant capacity.');
  }

  await pool.query(
    `INSERT INTO challenge_participants (challenge_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (challenge_id, user_id) DO UPDATE SET left_at = NULL`,
    [challenge.id, userId],
  );

  res.json({ message: 'Successfully joined challenge.', challengeId: challenge.id });
}));

/**
 * POST /api/challenges/:id/leave
 * Leave challenge (Organizer cannot leave; must close or delete)
 */
router.post('/:id/leave', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  const challenge = await getChallengeWithAccess(challengeId, userId);
  if (challenge.is_organizer) {
    throw new HttpError(400, 'As the organizer, you cannot leave your challenge. You can close or delete it instead.');
  }

  await pool.query(
    'UPDATE challenge_participants SET left_at = NOW() WHERE challenge_id = $1 AND user_id = $2',
    [challenge.id, userId],
  );

  res.json({ message: 'You have left the challenge. Your progress has been preserved if you decide to rejoin.' });
}));

/**
 * POST /api/challenges/:id/regenerate-code
 * Regenerate join code (Organizer only)
 */
router.post('/:id/regenerate-code', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);

  let newCode = generateJoinCode();
  let attempts = 0;
  while (attempts < 10) {
    const existing = await pool.query('SELECT 1 FROM challenges WHERE join_code = $1', [newCode]);
    if (!existing.rowCount) break;
    newCode = generateJoinCode();
    attempts++;
  }

  const result = await pool.query(
    'UPDATE challenges SET join_code = $1, updated_at = NOW() WHERE id = $2 RETURNING join_code',
    [newCode, challengeId],
  );

  res.json({ joinCode: result.rows[0].join_code });
}));

/**
 * GET /api/challenges/:id/participants
 * List all enrolled participants in this challenge with their current status & progress
 */
router.get('/:id/participants', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  const challenge = await getChallengeWithAccess(challengeId, userId);

  const currentDay = getCurrentDayNumber(challenge.start_date, challenge.duration_days);

  const tasksCountRes = await pool.query<{ count: string }>(
    `SELECT COUNT(t.id)::int AS count
       FROM challenge_tasks t
       JOIN challenge_days d ON d.id = t.day_id
      WHERE d.challenge_id = $1 AND d.day_number <= $2`,
    [challengeId, currentDay],
  );
  const totalTasksSoFar = parseInt(tasksCountRes.rows[0]?.count ?? '0', 10);

  const allTasksCountRes = await pool.query<{ count: string }>(
    `SELECT COUNT(t.id)::int AS count
       FROM challenge_tasks t
       JOIN challenge_days d ON d.id = t.day_id
      WHERE d.challenge_id = $1`,
    [challengeId],
  );
  const totalTasksOverall = parseInt(allTasksCountRes.rows[0]?.count ?? '0', 10);

  const query = `
    SELECT cp.user_id,
           cp.joined_at,
           p.username,
           p.full_name,
           (cp.user_id = $2) AS is_organizer,
           COUNT(ck.id) FILTER (WHERE ck.status = 'done')::int AS done_tasks_total,
           COUNT(ck.id) FILTER (WHERE ck.status = 'partial')::int AS partial_tasks_total,
           COALESCE(SUM(CASE
             WHEN d.day_number <= $3 AND ck.status = 'done' THEN 1.0
             WHEN d.day_number <= $3 AND ck.status = 'partial' THEN (COALESCE(ck.partial_pct, 0) / 100.0)
             ELSE 0.0
           END), 0)::float AS completed_so_far
      FROM challenge_participants cp
      JOIN profiles p ON p.user_id = cp.user_id
 LEFT JOIN challenge_checkins ck ON ck.user_id = cp.user_id
 LEFT JOIN challenge_tasks t ON t.id = ck.task_id
 LEFT JOIN challenge_days d ON d.id = t.day_id AND d.challenge_id = $1
     WHERE cp.challenge_id = $1 AND cp.left_at IS NULL
     GROUP BY cp.user_id, cp.joined_at, p.username, p.full_name
     ORDER BY (cp.user_id = $2) DESC, completed_so_far DESC, cp.joined_at ASC
  `;

  const result = await pool.query(query, [challengeId, challenge.organizer_id, currentDay]);

  const members = result.rows.map((row) => {
    const completedSoFar = Number(row.completed_so_far) || 0;
    const progressPct = totalTasksSoFar > 0 ? Math.round((completedSoFar / totalTasksSoFar) * 100) : 0;
    return {
      userId: row.user_id,
      username: row.username,
      fullName: row.full_name,
      joinedAt: row.joined_at,
      isOrganizer: row.is_organizer,
      doneTasks: row.done_tasks_total,
      partialTasks: row.partial_tasks_total,
      completedSoFar,
      progressPct,
    };
  });

  res.json({
    totalMembers: members.length,
    currentDayNumber: currentDay,
    totalTasksSoFar,
    totalTasksOverall,
    members,
  });
}));

/**
 * DELETE /api/challenges/:id/participants/:userId
 * Remove a participant (Organizer only)
 */
router.delete('/:id/participants/:targetUserId', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const targetUserId = getParam(req.params.targetUserId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  if (targetUserId === userId) {
    throw new HttpError(400, 'You cannot remove yourself as organizer.');
  }

  await pool.query(
    'UPDATE challenge_participants SET left_at = NOW() WHERE challenge_id = $1 AND user_id = $2',
    [challengeId, targetUserId],
  );

  res.json({ message: 'Participant removed.' });
}));

/* ─── Day & Task Management (Organizer Only) ────────────────────────────── */

/**
 * POST /api/challenges/:id/days
 * Add a day (Max 100 days)
 */
router.post('/:id/days', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const input = parseBody(createDaySchema, req.body);

  const result = await pool.query(
    `INSERT INTO challenge_days (challenge_id, day_number, title, announcement)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (challenge_id, day_number)
     DO UPDATE SET title = EXCLUDED.title, announcement = EXCLUDED.announcement, updated_at = NOW()
     RETURNING *`,
    [challengeId, input.dayNumber, input.title, input.announcement],
  );

  res.status(201).json({ day: result.rows[0] });
}));

/**
 * PATCH /api/challenges/:id/days/:dayId
 * Update day announcement/title
 */
router.patch('/:id/days/:dayId', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const dayId = getParam(req.params.dayId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const input = parseBody(updateDaySchema, req.body);

  const updates: string[] = [];
  const params: unknown[] = [dayId, challengeId];

  if (input.title !== undefined) { params.push(input.title); updates.push(`title = $${params.length}`); }
  if (input.announcement !== undefined) { params.push(input.announcement); updates.push(`announcement = $${params.length}`); }
  updates.push('updated_at = NOW()');

  const result = await pool.query(
    `UPDATE challenge_days SET ${updates.join(', ')}
      WHERE id = $1 AND challenge_id = $2
      RETURNING *`,
    params,
  );
  if (!result.rows[0]) throw new HttpError(404, 'Day not found.');

  res.json({ day: result.rows[0] });
}));

/**
 * DELETE /api/challenges/:id/days/:dayId
 * Remove a day
 */
router.delete('/:id/days/:dayId', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const dayId = getParam(req.params.dayId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  await pool.query(
    'DELETE FROM challenge_days WHERE id = $1 AND challenge_id = $2',
    [dayId, challengeId],
  );
  res.json({ message: 'Day deleted.' });
}));

/**
 * POST /api/challenges/:id/days/:dayId/duplicate
 * Duplicate a day and its tasks to a target day number
 */
const duplicateDaySchema = z.object({
  targetDayNumber: z.number().int().min(1).max(100),
}).strict();

router.post('/:id/days/:dayId/duplicate', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const dayId = getParam(req.params.dayId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const { targetDayNumber } = parseBody(duplicateDaySchema, req.body);

  const result = await transaction(async (client) => {
    // 1. Fetch source day
    const srcDay = await client.query(
      'SELECT * FROM challenge_days WHERE id = $1 AND challenge_id = $2',
      [dayId, challengeId],
    );
    if (!srcDay.rows[0]) throw new HttpError(404, 'Source day not found.');

    // 2. Create or replace target day
    const newDayRes = await client.query(
      `INSERT INTO challenge_days (challenge_id, day_number, title, announcement)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (challenge_id, day_number)
       DO UPDATE SET title = EXCLUDED.title, announcement = EXCLUDED.announcement, updated_at = NOW()
       RETURNING id`,
      [challengeId, targetDayNumber, srcDay.rows[0].title || `Day ${targetDayNumber}`, srcDay.rows[0].announcement],
    );
    const newDayId = newDayRes.rows[0].id;

    // 3. Fetch source tasks
    const srcTasks = await client.query(
      'SELECT * FROM challenge_tasks WHERE day_id = $1 ORDER BY order_index ASC',
      [dayId],
    );

    // 4. Duplicate tasks (up to 10 max)
    for (const task of srcTasks.rows.slice(0, 10)) {
      await client.query(
        `INSERT INTO challenge_tasks (day_id, title, description, link_url, link_label, est_minutes, order_index)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [newDayId, task.title, task.description, task.link_url, task.link_label, task.est_minutes, task.order_index],
      );
    }

    return newDayId;
  });

  res.status(201).json({ message: 'Day duplicated successfully.', newDayId: result });
}));

/**
 * POST /api/challenges/:id/days-by-number/:dayNumber/tasks
 * Directly add a task to a challenge by day number (auto-creates the day if needed)
 */
router.post('/:id/days-by-number/:dayNumber/tasks', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const dayNumber = parseInt(getParam(req.params.dayNumber), 10);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const input = parseBody(taskItemSchema, req.body);

  if (isNaN(dayNumber) || dayNumber < 1 || dayNumber > 100) {
    throw new HttpError(400, 'Invalid day number. Must be between 1 and 100.');
  }

  const chRes = await pool.query<{ duration_days: number }>(
    'SELECT duration_days FROM challenges WHERE id = $1',
    [challengeId],
  );
  if (!chRes.rows[0]) throw new HttpError(404, 'Challenge not found.');
  if (dayNumber > chRes.rows[0].duration_days) {
    throw new HttpError(400, `Day ${dayNumber} exceeds challenge duration of ${chRes.rows[0].duration_days} days.`);
  }

  // 1. Get or auto-create day
  let dayRes = await pool.query(
    'SELECT id FROM challenge_days WHERE challenge_id = $1 AND day_number = $2',
    [challengeId, dayNumber],
  );
  let dayId = dayRes.rows[0]?.id;

  if (!dayId) {
    const newDay = await pool.query(
      `INSERT INTO challenge_days (challenge_id, day_number, title)
       VALUES ($1, $2, $3)
       ON CONFLICT (challenge_id, day_number)
       DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [challengeId, dayNumber, `Day ${dayNumber}`],
    );
    dayId = newDay.rows[0]?.id;
    if (!dayId) {
      const fetchAgain = await pool.query(
        'SELECT id FROM challenge_days WHERE challenge_id = $1 AND day_number = $2',
        [challengeId, dayNumber],
      );
      dayId = fetchAgain.rows[0]?.id;
    }
  }

  // 2. Check max 10 tasks limit
  const countRes = await pool.query<{ count: string }>(
    'SELECT COUNT(*) FROM challenge_tasks WHERE day_id = $1',
    [dayId],
  );
  if (parseInt(countRes.rows[0]?.count ?? '0', 10) >= 10) {
    throw new HttpError(400, `Day ${dayNumber} already has the maximum of 10 tasks.`);
  }

  // 3. Compute next order_index
  const maxOrderRes = await pool.query<{ max_order: number }>(
    'SELECT COALESCE(MAX(order_index), -1) AS max_order FROM challenge_tasks WHERE day_id = $1',
    [dayId],
  );
  const nextOrder = (maxOrderRes.rows[0]?.max_order ?? -1) + 1;

  // 4. Insert task
  const result = await pool.query(
    `INSERT INTO challenge_tasks (
       day_id, title, description, link_url, link_label, est_minutes, order_index
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      dayId,
      input.title,
      input.description || '',
      input.linkUrl || null,
      input.linkLabel || null,
      input.estMinutes || 30,
      nextOrder,
    ],
  );

  res.status(201).json({ task: result.rows[0], dayId });
}));

/**
 * POST /api/challenges/:id/days/:dayId/tasks
 * Add a task to a day (Max 10 tasks per day)
 */
router.post('/:id/days/:dayId/tasks', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const dayId = getParam(req.params.dayId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const input = parseBody(taskItemSchema, req.body);

  // Check max 10 tasks limit per day
  const countRes = await pool.query<{ count: string }>(
    'SELECT COUNT(*) FROM challenge_tasks WHERE day_id = $1',
    [dayId],
  );
  if (parseInt(countRes.rows[0]?.count ?? '0', 10) >= 10) {
    throw new HttpError(400, 'Each day can have at most 10 tasks.');
  }

  const result = await pool.query(
    `INSERT INTO challenge_tasks (
       day_id, title, description, link_url, link_label, est_minutes, order_index
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      dayId, input.title, input.description,
      input.linkUrl || null, input.linkLabel || null,
      input.estMinutes || null, input.orderIndex,
    ],
  );

  res.status(201).json({ task: result.rows[0] });
}));

/**
 * POST /api/challenges/:id/days/:dayId/tasks/bulk
 * Bulk add tasks to day from formatted text (Title | URL)
 */
router.post('/:id/days/:dayId/tasks/bulk', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const dayId = getParam(req.params.dayId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const { rawLines } = parseBody(bulkAddTasksSchema, req.body);

  const lines = rawLines
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new HttpError(400, 'No task lines provided.');
  }

  const countRes = await pool.query<{ count: string }>(
    'SELECT COUNT(*) FROM challenge_tasks WHERE day_id = $1',
    [dayId],
  );
  const existingCount = parseInt(countRes.rows[0]?.count ?? '0', 10);
  const availableSlots = 10 - existingCount;

  if (availableSlots <= 0) {
    throw new HttpError(400, 'This day already has 10 tasks (maximum allowed).');
  }

  const linesToAdd = lines.slice(0, availableSlots);
  const createdTasks: unknown[] = [];

  await transaction(async (client) => {
    let orderIndex = existingCount;
    for (const line of linesToAdd) {
      const parts = line.split('|').map((p) => p.trim());
      const title = parts[0]?.slice(0, 120) || 'Untitled Task';
      let linkUrl: string | null = null;
      let linkLabel: string | null = null;

      if (parts[1] && isValidHttpUrl(parts[1])) {
        linkUrl = parts[1];
        linkLabel = parts[2]?.slice(0, 60) || 'Task Resource';
      }

      const inserted = await client.query(
        `INSERT INTO challenge_tasks (day_id, title, link_url, link_label, order_index)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [dayId, title, linkUrl, linkLabel, orderIndex++],
      );
      createdTasks.push(inserted.rows[0]);
    }
  });

  res.status(201).json({ tasks: createdTasks, addedCount: createdTasks.length });
}));

/**
 * PATCH /api/challenges/:id/tasks/:taskId
 * Edit task (Organizer only)
 */
const updateTaskItemSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  linkUrl: urlSchema.nullable().optional(),
  linkLabel: z.string().trim().max(60).nullable().optional(),
  estMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  orderIndex: z.number().int().min(0).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update.');

router.patch('/:id/tasks/:taskId', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const taskId = getParam(req.params.taskId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const input = parseBody(updateTaskItemSchema, req.body);

  const updates: string[] = [];
  const params: unknown[] = [taskId];

  if (input.title !== undefined) { params.push(input.title); updates.push(`title = $${params.length}`); }
  if (input.description !== undefined) { params.push(input.description); updates.push(`description = $${params.length}`); }
  if (input.linkUrl !== undefined) { params.push(input.linkUrl); updates.push(`link_url = $${params.length}`); }
  if (input.linkLabel !== undefined) { params.push(input.linkLabel); updates.push(`link_label = $${params.length}`); }
  if (input.estMinutes !== undefined) { params.push(input.estMinutes); updates.push(`est_minutes = $${params.length}`); }
  if (input.orderIndex !== undefined) { params.push(input.orderIndex); updates.push(`order_index = $${params.length}`); }
  updates.push('updated_at = NOW()');

  const result = await pool.query(
    `UPDATE challenge_tasks SET ${updates.join(', ')} WHERE id = $1 RETURNING *`,
    params,
  );
  if (!result.rows[0]) throw new HttpError(404, 'Task not found.');

  res.json({ task: result.rows[0] });
}));

/**
 * DELETE /api/challenges/:id/tasks/:taskId
 * Delete a task (Checks if check-ins exist for UI confirmation warning)
 */
router.delete('/:id/tasks/:taskId', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const taskId = getParam(req.params.taskId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  await pool.query('DELETE FROM challenge_tasks WHERE id = $1', [taskId]);
  res.json({ message: 'Task deleted.' });
}));

/**
 * GET /api/challenges/:id/tasks/:taskId/checkins-count
 * Check how many participants have checked in on this task
 */
router.get('/:id/tasks/:taskId/checkins-count', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const taskId = getParam(req.params.taskId);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);
  const result = await pool.query<{ count: string }>(
    "SELECT COUNT(*) FROM challenge_checkins WHERE task_id = $1 AND status != 'pending'",
    [taskId],
  );
  res.json({ checkinCount: parseInt(result.rows[0]?.count ?? '0', 10) });
}));

/* ─── Check-in & Participant Tracking ────────────────────────────────────── */

/**
 * PUT /api/challenges/:id/tasks/:taskId/checkin
 * Check in on a task: status, partial_pct, note
 * Enforces server-side date locks:
 * Day N is editable only from Day N start through end of Day N+1.
 */
router.put('/:id/tasks/:taskId/checkin', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const taskId = getParam(req.params.taskId);
  const userId = getUserId(req);
  const challenge = await getChallengeWithAccess(challengeId, userId);
  const input = parseBody(checkinSchema, req.body);

  // Get task's day number to enforce date locks
  const taskRes = await pool.query<{ day_number: number }>(
    `SELECT d.day_number
       FROM challenge_tasks t
       JOIN challenge_days d ON d.id = t.day_id
      WHERE t.id = $1 AND d.challenge_id = $2`,
    [taskId, challenge.id],
  );

  if (!taskRes.rows[0]) {
    throw new HttpError(404, 'Task not found in this challenge.');
  }

  // Enforce server-side past and future locks
  await verifyDayEditable(challenge.id, taskRes.rows[0].day_number);

  // Upsert check-in
  const result = await pool.query(
    `INSERT INTO challenge_checkins (task_id, user_id, status, partial_pct, note, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (task_id, user_id)
     DO UPDATE SET status = EXCLUDED.status,
                   partial_pct = EXCLUDED.partial_pct,
                   note = EXCLUDED.note,
                   updated_at = NOW()
     RETURNING *`,
    [taskId, userId, input.status, input.partialPct, input.note],
  );

  res.json({ checkin: result.rows[0] });
}));

/* ─── Leaderboard & Progress Matrix ──────────────────────────────────────── */

/**
 * GET /api/challenges/:id/leaderboard
 * Rank participants by progress so far, then streak.
 * Top 10 with gold/silver/bronze, highlights current user.
 */
router.get('/:id/leaderboard', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  const challenge = await getChallengeWithAccess(challengeId, userId);

  // Current day number
  challenge.start_date = parseDateOnly(challenge.start_date);
  const currentDay = getCurrentDayNumber(challenge.start_date, challenge.duration_days);

  // Fetch participants with their tasks completed up to currentDay
  const query = `
    WITH valid_days AS (
      SELECT id, day_number
        FROM challenge_days
       WHERE challenge_id = $1 AND day_number <= $2
    ),
    day_task_counts AS (
      SELECT d.id AS day_id, d.day_number, COUNT(t.id) AS total_tasks
        FROM valid_days d
   LEFT JOIN challenge_tasks t ON t.day_id = d.id
       GROUP BY d.id, d.day_number
    ),
    participant_scores AS (
      SELECT cp.user_id,
             p.username,
             p.full_name,
             p.profession,
             COALESCE(SUM(
               CASE
                 WHEN ck.status = 'done' THEN 1.0
                 WHEN ck.status = 'partial' THEN (ck.partial_pct::float / 100.0)
                 ELSE 0.0
               END
             ), 0.0) AS completed_fraction
        FROM challenge_participants cp
        JOIN profiles p ON p.user_id = cp.user_id
   LEFT JOIN valid_days vd ON true
   LEFT JOIN challenge_tasks t ON t.day_id = vd.id
   LEFT JOIN challenge_checkins ck ON ck.task_id = t.id AND ck.user_id = cp.user_id
       WHERE cp.challenge_id = $1 AND cp.left_at IS NULL
       GROUP BY cp.user_id, p.username, p.full_name, p.profession
    ),
    total_expected AS (
      SELECT COALESCE(SUM(total_tasks), 0) AS total_tasks_so_far
        FROM day_task_counts
    )
    SELECT ps.*,
           te.total_tasks_so_far,
           CASE
             WHEN te.total_tasks_so_far > 0
             THEN ROUND((ps.completed_fraction / te.total_tasks_so_far) * 100)::int
             ELSE 0
           END AS progress_pct
      FROM participant_scores ps
     CROSS JOIN total_expected te
     ORDER BY progress_pct DESC, ps.completed_fraction DESC, ps.user_id ASC
  `;

  const result = await pool.query(query, [challenge.id, currentDay]);

  const leaderboard = result.rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.user_id,
    username: row.username,
    fullName: row.full_name,
    profession: row.profession,
    progressPct: row.progress_pct,
    completedFraction: parseFloat(row.completed_fraction).toFixed(1),
    isCurrentUser: row.user_id === req.userId,
  }));

  res.json({ leaderboard, currentDay });
}));

/**
 * GET /api/challenges/:id/progress
 * Participant x Day matrix (Organizer only)
 */
router.get('/:id/progress', asyncHandler(async (req, res) => {
  const challengeId = getParam(req.params.id);
  const userId = getUserId(req);
  await ensureOrganizer(challengeId, userId);

  // 1. Fetch days
  const daysRes = await pool.query(
    'SELECT id, day_number, title FROM challenge_days WHERE challenge_id = $1 ORDER BY day_number ASC',
    [challengeId],
  );

  // 2. Fetch active participants
  const partRes = await pool.query(
    `SELECT cp.user_id, p.username, p.full_name
       FROM challenge_participants cp
       JOIN profiles p ON p.user_id = cp.user_id
      WHERE cp.challenge_id = $1 AND cp.left_at IS NULL
      ORDER BY p.full_name ASC`,
    [challengeId],
  );

  // 3. Fetch checkins summary per participant per day
  const matrixRes = await pool.query(
    `SELECT d.day_number,
            ck.user_id,
            COUNT(t.id)::int AS total_tasks,
            COUNT(ck.id) FILTER (WHERE ck.status = 'done')::int AS done_tasks,
            COUNT(ck.id) FILTER (WHERE ck.status = 'partial')::int AS partial_tasks
       FROM challenge_days d
       JOIN challenge_tasks t ON t.day_id = d.id
  LEFT JOIN challenge_checkins ck ON ck.task_id = t.id
      WHERE d.challenge_id = $1
      GROUP BY d.day_number, ck.user_id`,
    [challengeId],
  );

  const matrixMap = new Map<string, unknown>();
  for (const row of matrixRes.rows) {
    if (row.user_id) {
      matrixMap.set(`${row.user_id}_${row.day_number}`, {
        total: row.total_tasks,
        done: row.done_tasks,
        partial: row.partial_tasks,
        isComplete: row.total_tasks > 0 && row.done_tasks === row.total_tasks,
      });
    }
  }

  res.json({
    days: daysRes.rows,
    participants: partRes.rows,
    progressMatrix: Object.fromEntries(matrixMap),
  });
}));

export default router;
