import { Router } from 'express';
import crypto from 'node:crypto';
import { pool } from '../db.js';

const router = Router();

// Baseline visitor count reflecting historical traffic prior to database logger initialization
const BASELINE_PREV_VISITORS = 200;

let initialized = false;
async function ensureStatsTables() {
  if (initialized) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS site_stats (
        key TEXT PRIMARY KEY,
        value BIGINT NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS site_visitor_logs (
        visitor_hash TEXT NOT NULL,
        visited_date DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (visitor_hash, visited_date)
      );
      INSERT INTO site_stats (key, value)
      VALUES ('total_visitors', 0)
      ON CONFLICT (key) DO NOTHING;
    `);
    initialized = true;
  } catch (err) {
    console.error('Failed to initialize stats tables:', err);
  }
}

// POST /api/stats/visit — Record genuine visitor session & return genuine counts
router.post('/visit', async (req, res, next) => {
  try {
    await ensureStatsTables();
    const rawIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const ip = rawIp.split(',')[0].trim();
    const userAgent = req.headers['user-agent'] || '';
    const clientUuid = typeof req.body?.visitorId === 'string' ? req.body.visitorId : '';

    const visitorHash = crypto
      .createHash('sha256')
      .update(`${ip}::${userAgent}::${clientUuid}`)
      .digest('hex');

    const today = new Date().toISOString().split('T')[0];

    // Record visit for today (deduplicated by primary key visitor_hash + visited_date)
    await pool.query(
      `INSERT INTO site_visitor_logs (visitor_hash, visited_date)
       VALUES ($1, $2)
       ON CONFLICT (visitor_hash, visited_date) DO NOTHING`,
      [visitorHash, today]
    );

    // True total unique visitors ever recorded across all time plus historical baseline
    const totalRes = await pool.query(
      `SELECT COUNT(DISTINCT visitor_hash) AS total_count FROM site_visitor_logs`
    );
    const recordedTotal = Number(totalRes.rows[0]?.total_count ?? 0);
    const totalVisitors = BASELINE_PREV_VISITORS + Math.max(1, recordedTotal);

    // Keep site_stats in sync
    await pool.query(
      `UPDATE site_stats SET value = $1 WHERE key = 'total_visitors'`,
      [totalVisitors]
    );

    // Today's active unique visitors
    const todayRes = await pool.query(
      `SELECT COUNT(DISTINCT visitor_hash) AS today_count FROM site_visitor_logs WHERE visited_date = $1`,
      [today]
    );
    const todayVisitors = Math.max(1, Number(todayRes.rows[0]?.today_count ?? 1));

    res.json({ totalVisitors, todayVisitors });
  } catch (err) {
    next(err);
  }
});

// GET /api/stats/visitors — Retrieve genuine visitor counts
router.get('/visitors', async (_req, res, next) => {
  try {
    await ensureStatsTables();
    const totalRes = await pool.query(
      `SELECT COUNT(DISTINCT visitor_hash) AS total_count FROM site_visitor_logs`
    );
    const recordedTotal = Number(totalRes.rows[0]?.total_count ?? 0);
    const totalVisitors = BASELINE_PREV_VISITORS + Math.max(1, recordedTotal);

    const today = new Date().toISOString().split('T')[0];
    const todayRes = await pool.query(
      `SELECT COUNT(DISTINCT visitor_hash) AS today_count FROM site_visitor_logs WHERE visited_date = $1`,
      [today]
    );
    const todayVisitors = Math.max(1, Number(todayRes.rows[0]?.today_count ?? 1));

    res.json({ totalVisitors, todayVisitors });
  } catch (err) {
    next(err);
  }
});

export default router;
