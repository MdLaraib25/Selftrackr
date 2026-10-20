import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../db.js';
import { jwtSecret } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError, parseBody } from '../middleware/errors.js';
import { verifyFirebaseToken, isFirebaseConfigured } from '../firebase.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).refine((value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Password must be 72 bytes or fewer.'),
}).strict();

const registrationSchema = credentialsSchema.extend({
  fullName: z.string().trim().min(1).max(100),
  username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/)
    .transform((value) => value.toLowerCase()),
}).strict();

const syncProfileSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/).transform((v) => v.toLowerCase()).optional(),
  fullName: z.string().trim().min(1).max(100).optional(),
}).strict();

const linkLegacySchema = z.object({
  legacyEmail: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
  legacyPassword: z.string().min(1).max(72),
}).strict();

function createToken(userId: string): string {
  return jwt.sign({}, jwtSecret(), {
    algorithm: 'HS256',
    subject: userId,
    issuer: 'selftrackr',
    expiresIn: '7d',
  });
}

// -------------------------------------------------------------
// Current Authenticated User Info
// -------------------------------------------------------------
router.get('/me', requireAuth, asyncHandler(async (request, response) => {
  const result = await pool.query(
    `SELECT u.id, u.email, u.firebase_uid, u.created_at,
            p.username, p.full_name, p.bio, p.profession, p.goal,
            p.goal_target_date, p.social_links
       FROM users u JOIN profiles p ON p.user_id = u.id
      WHERE u.id = $1`,
    [request.userId],
  );
  if (!result.rowCount) throw new HttpError(404, 'Account not found.');
  response.json({ user: result.rows[0] });
}));

// -------------------------------------------------------------
// Synchronize Profile (useful after Firebase signup/login)
// -------------------------------------------------------------
router.post('/sync', requireAuth, asyncHandler(async (request, response) => {
  const input = parseBody(syncProfileSchema, request.body);

  if (input.fullName || input.username) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (input.username) {
        const usernameCheck = await client.query(
          'SELECT 1 FROM profiles WHERE LOWER(username) = LOWER($1) AND user_id != $2',
          [input.username, request.userId]
        );
        if (usernameCheck.rowCount) {
          throw new HttpError(409, 'That username is already taken.');
        }
      }

      await client.query(
        `UPDATE profiles
            SET full_name = COALESCE($1, full_name),
                username = COALESCE($2, username),
                updated_at = NOW()
          WHERE user_id = $3`,
        [input.fullName ?? null, input.username ?? null, request.userId]
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const result = await pool.query(
    `SELECT u.id, u.email, u.firebase_uid, u.created_at,
            p.username, p.full_name, p.bio, p.profession, p.goal,
            p.goal_target_date, p.social_links
       FROM users u JOIN profiles p ON p.user_id = u.id
      WHERE u.id = $1`,
    [request.userId],
  );
  response.json({ user: result.rows[0] });
}));

// -------------------------------------------------------------
// Explicit Legacy Account Linking
// -------------------------------------------------------------
router.post('/link-legacy', asyncHandler(async (request, response) => {
  const authorization = request.header('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new HttpError(401, 'Sign in with Firebase to link your account.');

  let firebaseUid: string;
  if (isFirebaseConfigured()) {
    try {
      const decoded = await verifyFirebaseToken(token);
      firebaseUid = decoded.uid;
    } catch {
      throw new HttpError(401, 'Invalid or expired Firebase token.');
    }
  } else {
    throw new HttpError(400, 'Firebase is not yet configured on the server.');
  }

  const { legacyEmail, legacyPassword } = parseBody(linkLegacySchema, request.body);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Find legacy user
    const legacyUser = await client.query<{ id: string; password_hash: string | null; firebase_uid: string | null; email: string }>(
      'SELECT id, email, password_hash, firebase_uid FROM users WHERE LOWER(email) = LOWER($1)',
      [legacyEmail]
    );

    if (!legacyUser.rows[0] || !legacyUser.rows[0].password_hash) {
      throw new HttpError(404, 'No legacy password-protected account found with that email.');
    }

    const legacy = legacyUser.rows[0];
    const passwordHash = legacy.password_hash;
    if (!passwordHash) {
      throw new HttpError(404, 'No legacy password-protected account found with that email.');
    }

    const passwordMatches = await bcrypt.compare(legacyPassword, passwordHash);
    if (!passwordMatches) {
      throw new HttpError(401, 'Invalid legacy password. Verification failed.');
    }

    if (legacy.firebase_uid && legacy.firebase_uid !== firebaseUid) {
      throw new HttpError(409, 'This legacy account is already linked to another Firebase identity.');
    }

    // Set firebase_uid on the legacy user
    await client.query('UPDATE users SET firebase_uid = $1, updated_at = NOW() WHERE id = $2', [
      firebaseUid,
      legacy.id,
    ]);

    const result = await client.query(
      `SELECT u.id, u.email, u.firebase_uid, u.created_at,
              p.username, p.full_name, p.bio, p.profession, p.goal,
              p.goal_target_date, p.social_links
         FROM users u JOIN profiles p ON p.user_id = u.id
        WHERE u.id = $1`,
      [legacy.id]
    );

    await client.query('COMMIT');
    response.json({ message: 'Legacy account successfully linked.', user: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

// -------------------------------------------------------------
// Legacy Register & Login (kept for backward compatibility)
// -------------------------------------------------------------
router.post('/register', authLimiter, asyncHandler(async (request, response) => {
  const input = parseBody(registrationSchema, request.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const client = await pool.connect();
  let userId: string;
  try {
    await client.query('BEGIN');
    const user = await client.query<{ id: string }>(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
      [input.email, passwordHash],
    );
    userId = user.rows[0].id;
    await client.query(
      'INSERT INTO profiles (user_id, username, full_name) VALUES ($1, $2, $3)',
      [userId, input.username, input.fullName],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  response.status(201).json({
    token: createToken(userId),
    user: { id: userId, email: input.email, username: input.username, fullName: input.fullName },
  });
}));

router.post('/login', authLimiter, asyncHandler(async (request, response) => {
  const input = parseBody(credentialsSchema, request.body);
  const result = await pool.query<{
    id: string;
    email: string;
    password_hash: string;
    username: string;
    full_name: string;
  }>(
    `SELECT u.id, u.email, u.password_hash, p.username, p.full_name
       FROM users u JOIN profiles p ON p.user_id = u.id
      WHERE LOWER(u.email) = $1`,
    [input.email],
  );
  const user = result.rows[0];
  const passwordMatches = user && user.password_hash
    ? await bcrypt.compare(input.password, user.password_hash)
    : (await bcrypt.hash(input.password, 12), false);
  if (!user || !passwordMatches) {
    throw new HttpError(401, 'Email or password is incorrect.');
  }

  response.json({
    token: createToken(user.id),
    user: { id: user.id, email: user.email, username: user.username, fullName: user.full_name },
  });
}));

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(8).refine((value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Password must be 72 bytes or fewer.'),
}).strict();

router.patch('/change-password', requireAuth, asyncHandler(async (request, response) => {
  const { currentPassword, newPassword } = parseBody(changePasswordSchema, request.body);
  const result = await pool.query<{ password_hash: string | null }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [request.userId],
  );
  if (!result.rowCount) throw new HttpError(404, 'Account not found.');
  if (!result.rows[0].password_hash) {
    throw new HttpError(400, 'This account is managed through Firebase Auth. Please use Firebase password reset.');
  }
  const passwordMatches = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
  if (!passwordMatches) throw new HttpError(401, 'Current password is incorrect.');
  const newHash = await bcrypt.hash(newPassword, 12);
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, request.userId]);
  response.json({ message: 'Password changed successfully.' });
}));

export default router;
