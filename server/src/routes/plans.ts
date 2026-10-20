import { Router } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError, parseBody } from '../middleware/errors.js';

const router = Router();
router.use(requireAuth);

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, 'Date must be a real date in YYYY-MM-DD format.');

const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(5000).nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(1_440),
}).strict();

const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(['pending', 'partial', 'completed', 'not_completed']).optional(),
  progressPercent: z.number().int().min(0).max(100).optional(),
  progress_percent: z.number().int().min(0).max(100).optional(),
  estimatedMinutes: z.number().int().min(1).max(1_440).optional(),
  estimated_minutes: z.number().int().min(1).max(1_440).optional(),
  actualMinutes: z.number().int().min(0).max(1_440).nullable().optional(),
  actual_minutes: z.number().int().min(0).max(1_440).nullable().optional(),
  position: z.number().int().min(0).max(100_000).optional(),
}).passthrough().refine((value) => Object.keys(value).length > 0, 'Provide at least one task field.');

const renamePlanSchema = z.object({
  title: z.string().trim().min(1).max(100),
}).strict();

const copyPlanSchema = z.object({
  targetDate: dateSchema,
  mode: z.enum(['append', 'replace']).default('append'),
}).strict();

function parseDate(value: unknown): string {
  const result = dateSchema.safeParse(value);
  if (!result.success) throw new HttpError(400, 'Date must be a real date in YYYY-MM-DD format.');
  return result.data;
}

async function isEditableDate(date: string, executor: Pick<PoolClient, 'query'> = pool) {
  // Allow editing within a flexible window to account for international timezones
  const result = await executor.query<{ editable: boolean }>(
    'SELECT ($1::date BETWEEN CURRENT_DATE - 2 AND CURRENT_DATE + 7) AS editable', [date],
  );
  return result.rows[0]?.editable ?? false;
}

async function ensureEditableDate(date: string, executor: Pick<PoolClient, 'query'> = pool) {
  if (!(await isEditableDate(date, executor))) {
    throw new HttpError(403, 'Plans can be changed through the day after they are planned. Future plans are limited to the next 6 days.');
  }
}

async function getOrCreatePlan(userId: string, date: string, executor: Pick<PoolClient, 'query'> = pool) {
  const inserted = await executor.query<{ id: string }>(
    `INSERT INTO daily_plans (user_id, plan_date) VALUES ($1, $2)
     ON CONFLICT (user_id, plan_date) DO NOTHING RETURNING id`, [userId, date],
  );
  if (inserted.rows[0]) return inserted.rows[0].id;

  const existing = await executor.query<{ id: string }>(
    'SELECT id FROM daily_plans WHERE user_id = $1 AND plan_date = $2', [userId, date],
  );
  return existing.rows[0].id;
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

router.get('/:date', asyncHandler(async (request, response) => {
  const date = parseDate(request.params.date);
  const editable = await isEditableDate(date);
  const planResult = await pool.query(
    `SELECT id, plan_date::text AS date, title
       FROM daily_plans WHERE user_id = $1 AND plan_date = $2`, [request.userId, date],
  );
  if (!planResult.rows[0]) {
    response.json({ plan: null, tasks: [], readOnly: !editable });
    return;
  }

  const tasks = await pool.query(
    `SELECT id, title, notes, status, progress_percent, estimated_minutes,
            actual_minutes, position, completed_at, created_at, updated_at
       FROM tasks WHERE plan_id = $1 ORDER BY position, created_at`, [planResult.rows[0].id],
  );
  response.json({
    plan: planResult.rows[0],
    tasks: tasks.rows,
    readOnly: !editable,
  });
}));

router.patch('/:date', asyncHandler(async (request, response) => {
  const date = parseDate(request.params.date);
  const { title } = parseBody(renamePlanSchema, request.body);
  await ensureEditableDate(date);
  const planId = await getOrCreatePlan(request.userId!, date);
  const result = await pool.query(
    `UPDATE daily_plans SET title = $1, updated_at = NOW()
      WHERE id = $2 RETURNING id, plan_date::text AS date, title`, [title, planId],
  );
  response.json({ plan: result.rows[0] });
}));

router.delete('/:date', asyncHandler(async (request, response) => {
  const date = parseDate(request.params.date);
  await ensureEditableDate(date);
  const result = await pool.query(
    'DELETE FROM daily_plans WHERE user_id = $1 AND plan_date = $2', [request.userId, date],
  );
  response.json({ deleted: (result.rowCount ?? 0) > 0 });
}));

router.post('/:date/copy', asyncHandler(async (request, response) => {
  const sourceDate = parseDate(request.params.date);
  const { targetDate, mode } = parseBody(copyPlanSchema, request.body);
  if (sourceDate === targetDate) throw new HttpError(400, 'Choose a different target day.');
  await ensureEditableDate(targetDate);

  const copied = await transaction(async (client) => {
    const source = await client.query<{ id: string; title: string }>(
      'SELECT id, title FROM daily_plans WHERE user_id = $1 AND plan_date = $2',
      [request.userId, sourceDate],
    );
    if (!source.rows[0]) throw new HttpError(404, 'The source day has no plan to copy.');

    const targetId = await getOrCreatePlan(request.userId!, targetDate, client);
    if (mode === 'replace') {
      await client.query('DELETE FROM tasks WHERE plan_id = $1', [targetId]);
      await client.query('UPDATE daily_plans SET title = $1 WHERE id = $2', [source.rows[0].title, targetId]);
    }

    const inserted = await client.query(
      `INSERT INTO tasks (plan_id, title, notes, estimated_minutes, position)
       SELECT $1, title, notes, estimated_minutes,
              COALESCE((SELECT MAX(position) + 1 FROM tasks WHERE plan_id = $1), 0)
                + ROW_NUMBER() OVER (ORDER BY position, created_at) - 1
         FROM tasks WHERE plan_id = $2
       RETURNING id`, [targetId, source.rows[0].id],
    );
    return inserted.rowCount ?? 0;
  });

  response.status(201).json({ targetDate, copiedTasks: copied, mode });
}));

router.post('/:date/tasks', asyncHandler(async (request, response) => {
  const date = parseDate(request.params.date);
  const input = parseBody(createTaskSchema, request.body);
  await ensureEditableDate(date);
  const planId = await getOrCreatePlan(request.userId!, date);
  const result = await pool.query(
    `INSERT INTO tasks (plan_id, title, notes, estimated_minutes, position)
     VALUES ($1, $2, $3, $4,
       COALESCE((SELECT MAX(position) + 1 FROM tasks WHERE plan_id = $1), 0))
     RETURNING id, title, notes, status, progress_percent, estimated_minutes,
               actual_minutes, position, completed_at`,
    [planId, input.title, input.notes ?? null, input.estimatedMinutes ?? null],
  );
  response.status(201).json({ task: result.rows[0] });
}));

router.patch('/tasks/:taskId', asyncHandler(async (request, response) => {
  const taskId = z.string().uuid().parse(request.params.taskId);
  const input = parseBody(updateTaskSchema, request.body);
  const currentResult = await pool.query<{
    id: string; plan_date: string; status: string; progress_percent: number; estimated_minutes: number | null; actual_minutes: number | null; completed_at: Date | null;
  }>(
    `SELECT t.id, p.plan_date::text AS plan_date, t.status, t.progress_percent, t.estimated_minutes, t.actual_minutes, t.completed_at
       FROM tasks t JOIN daily_plans p ON p.id = t.plan_id
      WHERE t.id = $1 AND p.user_id = $2`, [taskId, request.userId],
  );
  const current = currentResult.rows[0];
  if (!current) throw new HttpError(404, 'Task not found.');
  const status = input.status ?? current.status;
  let progress = input.progressPercent ?? (input as { progress_percent?: number }).progress_percent ?? current.progress_percent;
  if (status === 'completed') progress = 100;
  else if (status === 'pending' || status === 'not_completed') progress = 0;
  else if (progress < 1 || progress > 99) progress = 50;

  const actualMinutes = input.actualMinutes ?? (input as { actual_minutes?: number | null }).actual_minutes;
  const estimatedMinutes = input.estimatedMinutes ?? (input as { estimated_minutes?: number }).estimated_minutes;
  const estMins = estimatedMinutes ?? current.estimated_minutes ?? 60;

  const mutableFields: Record<string, unknown> = {
    status,
    progress_percent: progress,
    completed_at: status === 'completed' ? current.completed_at ?? new Date() : null,
    updated_at: new Date(),
  };

  if (status === 'partial') {
    if (actualMinutes !== undefined && actualMinutes !== null) {
      mutableFields.actual_minutes = actualMinutes;
    } else {
      mutableFields.actual_minutes = Math.max(1, Math.round((estMins * progress) / 100));
    }
  } else if (status === 'completed') {
    mutableFields.actual_minutes = actualMinutes ?? current.actual_minutes ?? estMins;
  } else {
    mutableFields.actual_minutes = null;
  }
  if (estimatedMinutes !== undefined) {
    mutableFields.estimated_minutes = estimatedMinutes;
  }
  if (input.title !== undefined) {
    mutableFields.title = input.title;
  }
  if (input.notes !== undefined) {
    mutableFields.notes = input.notes;
  }
  if (input.position !== undefined) {
    mutableFields.position = input.position;
  }

  const entries = Object.entries(mutableFields);
  const assignments = entries.map(([column], index) => `${column} = $${index + 2}`);
  const result = await pool.query(
    `UPDATE tasks SET ${assignments.join(', ')} WHERE id = $1
     RETURNING id, title, notes, status, progress_percent, estimated_minutes,
               actual_minutes, position, completed_at, updated_at`,
    [taskId, ...entries.map(([, value]) => value)],
  );
  response.json({ task: result.rows[0] });
}));

router.delete('/tasks/:taskId', asyncHandler(async (request, response) => {
  const taskId = z.string().uuid().parse(request.params.taskId);
  const task = await pool.query<{ plan_date: string }>(
    `SELECT p.plan_date::text AS plan_date
       FROM tasks t JOIN daily_plans p ON p.id = t.plan_id
      WHERE t.id = $1 AND p.user_id = $2`, [taskId, request.userId],
  );
  if (!task.rows[0]) throw new HttpError(404, 'Task not found.');
  await ensureEditableDate(task.rows[0].plan_date);
  await pool.query('DELETE FROM tasks WHERE id = $1', [taskId]);
  response.json({ deleted: true });
}));

export default router;
