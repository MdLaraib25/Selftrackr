import type { RequestHandler } from 'express';
import type { PoolClient } from 'pg';
import jwt from 'jsonwebtoken';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { pool } from '../db.js';
import { jwtSecret } from '../config.js';
import { HttpError } from './errors.js';
import { verifyFirebaseToken, isFirebaseConfigured } from '../firebase.js';

async function generateUniqueUsername(client: PoolClient, preferred: string): Promise<string> {
  const clean = preferred.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'user';
  let candidate = clean.length >= 3 ? clean : `user_${clean}`;

  const existing = await client.query('SELECT 1 FROM profiles WHERE LOWER(username) = LOWER($1)', [candidate]);
  if (!existing.rowCount) return candidate;

  for (let i = 0; i < 10; i++) {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const testCandidate = `${candidate.slice(0, 19)}_${randomSuffix}`.slice(0, 24);
    const check = await client.query('SELECT 1 FROM profiles WHERE LOWER(username) = LOWER($1)', [testCandidate]);
    if (!check.rowCount) return testCandidate;
  }
  return `user_${Date.now().toString(36)}`;
}

export async function resolveOrCreateFirebaseUser(decoded: DecodedIdToken): Promise<string> {
  const uid = decoded.uid;
  const email = (decoded.email || '').toLowerCase().trim();
  const name = decoded.name || (email ? email.split('@')[0] : 'User');

  const client = await pool.connect();
  try {
    // 1. Direct lookup by Firebase UID
    const byUid = await client.query<{ id: string }>('SELECT id FROM users WHERE firebase_uid = $1', [uid]);
    if (byUid.rows[0]) {
      return byUid.rows[0].id;
    }

    // 2. Check if a legacy record exists with the same email
    if (email) {
      const byEmail = await client.query<{ id: string; firebase_uid: string | null }>(
        'SELECT id, firebase_uid FROM users WHERE LOWER(email) = LOWER($1)',
        [email]
      );

      if (byEmail.rows[0]) {
        const existing = byEmail.rows[0];
        if (existing.firebase_uid === uid) {
          return existing.id;
        }
        if (!existing.firebase_uid) {
          // Prevent automatic merging without legacy password authentication
          throw new HttpError(
            409,
            'An existing Selftrackr account with this email was found. Please enter your previous password to link your account.',
            { code: 'LEGACY_ACCOUNT_EXISTS', email }
          );
        }
        throw new HttpError(409, 'An account with this email is already registered to a different user identity.');
      }
    }

    // 3. Create new user and profile idempotently
    await client.query('BEGIN');
    try {
      const userResult = await client.query<{ id: string }>(
        'INSERT INTO users (email, firebase_uid, password_hash) VALUES ($1, $2, NULL) RETURNING id',
        [email || `${uid}@firebase.user`, uid]
      );
      const newUserId = userResult.rows[0].id;

      const username = await generateUniqueUsername(client, name);
      await client.query(
        'INSERT INTO profiles (user_id, username, full_name) VALUES ($1, $2, $3)',
        [newUserId, username, name]
      );
      await client.query('COMMIT');
      return newUserId;
    } catch (insertError: any) {
      await client.query('ROLLBACK');
      // If concurrent insert occurred with the same firebase_uid
      if (insertError?.code === '23505') {
        const retry = await client.query<{ id: string }>('SELECT id FROM users WHERE firebase_uid = $1', [uid]);
        if (retry.rows[0]) return retry.rows[0].id;
      }
      throw insertError;
    }
  } finally {
    client.release();
  }
}

export const requireAuth: RequestHandler = async (request, _response, next) => {
  const authorization = request.header('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    next(new HttpError(401, 'Sign in to continue.'));
    return;
  }

  // Inspect the token format to distinguish Firebase ID tokens from legacy tokens
  const unverified = jwt.decode(token, { complete: true }) as {
    header?: { alg?: string; kid?: string; typ?: string };
    payload?: { iss?: string; aud?: string; sub?: string };
  } | null;

  const isFirebaseToken = Boolean(
    unverified?.header?.alg === 'RS256' ||
    unverified?.payload?.iss?.startsWith('https://securetoken.google.com/')
  );

  // 1. Process as Firebase ID Token
  if (isFirebaseToken) {
    if (!isFirebaseConfigured()) {
      console.error(
        '[AUTH ERROR] Received Firebase ID token, but Firebase Admin credentials are not configured on the server. ' +
        'Please verify FIREBASE_SERVICE_ACCOUNT in Railway variables.'
      );
      next(
        new HttpError(
          500,
          'Authentication service configuration error on server. Please verify FIREBASE_SERVICE_ACCOUNT is set.',
          { code: 'FIREBASE_NOT_CONFIGURED' }
        )
      );
      return;
    }

    let decoded: DecodedIdToken;
    try {
      decoded = await verifyFirebaseToken(token);
    } catch (firebaseErr: any) {
      console.error('[AUTH ERROR] Firebase ID token verification failed:', firebaseErr?.code || firebaseErr?.message);
      if (firebaseErr?.code === 'auth/id-token-expired') {
        next(new HttpError(401, 'Your session has expired. Please sign in again.'));
        return;
      }
      if (firebaseErr?.code === 'auth/id-token-revoked') {
        next(new HttpError(401, 'Your session was revoked. Please sign in again.'));
        return;
      }
      next(
        new HttpError(401, 'Authentication token is invalid.', {
          code: firebaseErr?.code || 'INVALID_TOKEN',
          message: firebaseErr?.message,
        })
      );
      return;
    }

    // Require email verification for password accounts
    const isPasswordProvider = decoded.firebase?.sign_in_provider === 'password';
    if (isPasswordProvider && !decoded.email_verified) {
      next(
        new HttpError(
          403,
          'Please verify your email address to access Selftrackr. Check your inbox for the verification link.',
          { code: 'EMAIL_NOT_VERIFIED' }
        )
      );
      return;
    }

    try {
      const userId = await resolveOrCreateFirebaseUser(decoded);
      request.userId = userId;
      request.firebaseUser = decoded;
      next();
      return;
    } catch (userResolutionErr) {
      next(userResolutionErr);
      return;
    }
  }

  // 2. Process as legacy JWT (for existing sessions)
  try {
    const payload = jwt.verify(token, jwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'selftrackr',
    });
    if (typeof payload === 'string' || !payload.sub) {
      throw new Error('Token has no subject.');
    }
    request.userId = payload.sub;
    next();
  } catch {
    next(new HttpError(401, 'Your session is invalid or expired.'));
  }
};
