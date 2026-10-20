import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import authRoutes from './routes/auth.js';
import planRoutes from './routes/plans.js';
import profileRoutes from './routes/profiles.js';
import statsRoutes from './routes/stats.js';
import challengeRoutes from './routes/challenges.js';
import { errorHandler, HttpError } from './middleware/errors.js';
import { pool } from './db.js';

const app = express();
const allowedOrigins = (process.env.CLIENT_URL ?? 'http://localhost:5173,https://selftrackr.vercel.app')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''));

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or server-to-server health checks)
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.replace(/\/$/, '');
      if (
        allowedOrigins.includes(cleanOrigin) ||
        cleanOrigin.endsWith('.vercel.app') ||
        cleanOrigin.includes('localhost') ||
        cleanOrigin.includes('127.0.0.1')
      ) {
        return callback(null, true);
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '100kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }));

// Root info & healthcheck endpoints for Railway / uptime monitors
app.get('/', (_request, response) => {
  response.json({ name: 'Selftrackr API', status: 'ok', time: new Date().toISOString() });
});

app.get(['/health', '/api/health'], async (_request, response) => {
  try {
    await pool.query('SELECT 1');
    response.json({ status: 'ok', database: 'connected' });
  } catch {
    response.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/profiles', profileRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/challenges', challengeRoutes);
app.get('/api/leaderboard', (req, res, next) => {
  req.url = '/leaderboard';
  profileRoutes(req, res, next);
});
app.use((_request, _response, next) => next(new HttpError(404, 'Route not found.')));
app.use(errorHandler);

export default app;
