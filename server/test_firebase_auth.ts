import 'dotenv/config';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from './src/db.js';
import { resolveOrCreateFirebaseUser, requireAuth } from './src/middleware/auth.js';
import { HttpError } from './src/middleware/errors.js';
import { isFirebaseConfigured, getFirebaseProjectId } from './src/firebase.js';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { Request, Response, NextFunction } from 'express';

async function runAuthTests() {
  console.log('--- STARTING FIREBASE AUTH TEST SUITE ---');

  const testUid = `test_fb_${Math.random().toString(36).substring(2, 10)}`;
  const testEmail = `${testUid}@example.com`;

  const mockToken: DecodedIdToken = {
    uid: testUid,
    email: testEmail,
    email_verified: true,
    auth_time: Math.floor(Date.now() / 1000),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    aud: 'selftrackr-aeaf7',
    iss: 'https://securetoken.google.com/selftrackr-aeaf7',
    sub: testUid,
    firebase: {
      identities: { 'google.com': [testUid] },
      sign_in_provider: 'google.com',
    },
  };

  try {
    // 1. Provision new user from Firebase identity
    const userId1 = await resolveOrCreateFirebaseUser(mockToken);
    assert.ok(userId1, 'User ID should be returned');
    console.log('✓ Provisioned new user with PostgreSQL UUID:', userId1);

    // Verify row in users table
    const userRow = await pool.query<{ id: string; email: string; firebase_uid: string }>(
      'SELECT id, email, firebase_uid FROM users WHERE id = $1',
      [userId1]
    );
    assert.equal(userRow.rows[0].firebase_uid, testUid, 'firebase_uid should match');
    assert.equal(userRow.rows[0].email, testEmail, 'email should match');
    console.log('✓ users table record verified with firebase_uid');

    // Verify row in profiles table
    const profileRow = await pool.query<{ user_id: string; username: string }>(
      'SELECT user_id, username FROM profiles WHERE user_id = $1',
      [userId1]
    );
    assert.equal(profileRow.rows[0].user_id, userId1, 'profile record should exist');
    console.log('✓ profiles table record verified');

    // 2. Test Idempotency: resolving again returns the same UUID
    const userId2 = await resolveOrCreateFirebaseUser(mockToken);
    assert.equal(userId1, userId2, 'Subsequent resolutions must return the same PostgreSQL UUID');
    console.log('✓ Idempotency verified: identical UUID returned without duplicate rows');

    // 3. Test Protection Against Unsafe Automatic Merging:
    // Create a legacy user with password
    const legacyEmail = `legacy_${Math.random().toString(36).substring(2, 10)}@example.com`;
    const rawPassword = 'LegacyPassword123!';
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const legacyUser = await pool.query<{ id: string }>(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
      [legacyEmail, passwordHash]
    );
    await pool.query(
      "INSERT INTO profiles (user_id, username, full_name) VALUES ($1, $2, 'Legacy User')",
      [legacyUser.rows[0].id, `leg_${Math.random().toString(36).substring(2, 8)}`]
    );

    const linkingUid = `fb_link_${Math.random().toString(36).substring(2, 10)}`;
    const newFirebaseTokenForLegacyEmail: DecodedIdToken = {
      ...mockToken,
      uid: linkingUid,
      email: legacyEmail,
      email_verified: true,
      sub: linkingUid,
    };

    // Attempting automatic resolution should be REJECTED (no silent hijacking)
    let autoMergeRejected = false;
    try {
      await resolveOrCreateFirebaseUser(newFirebaseTokenForLegacyEmail);
    } catch (err: any) {
      if (err instanceof HttpError && (err.details as any)?.code === 'LEGACY_ACCOUNT_EXISTS') {
        autoMergeRejected = true;
      }
    }
    assert.ok(autoMergeRejected, 'Automatic merging based only on matching email must be rejected');
    console.log('✓ Protection against silent account merging verified');

    // 4. Test Explicit Account Linking with Legacy Password Verification
    const passwordMatches = await bcrypt.compare(rawPassword, passwordHash);
    assert.ok(passwordMatches, 'Legacy password verification must succeed');

    // Explicitly link the legacy account to this Firebase UID
    await pool.query('UPDATE users SET firebase_uid = $1 WHERE id = $2', [linkingUid, legacyUser.rows[0].id]);

    // Now resolveOrCreateFirebaseUser should return the existing legacy UUID
    const linkedUserId = await resolveOrCreateFirebaseUser(newFirebaseTokenForLegacyEmail);
    assert.equal(linkedUserId, legacyUser.rows[0].id, 'Linked user must preserve the original legacy UUID');
    console.log('✓ Explicit legacy account linking verified: original user data preserved');

    // 5. Test Token Detection in requireAuth Middleware (distinguishing Firebase RS256 vs legacy HS256)
    // Construct an unverified Firebase RS256 token format
    const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const payloadB64 = Buffer.from(
      JSON.stringify({ iss: 'https://securetoken.google.com/selftrackr-aeaf7', aud: 'selftrackr-aeaf7', sub: 'user_123' })
    ).toString('base64url');
    const fakeFirebaseToken = `${headerB64}.${payloadB64}.fake_signature`;

    let authErrorPassed: any = null;
    const mockReq = {
      header: (name: string) => (name.toLowerCase() === 'authorization' ? `Bearer ${fakeFirebaseToken}` : undefined),
    } as unknown as Request;
    const mockRes = {} as Response;
    const mockNext: NextFunction = (err?: any) => {
      authErrorPassed = err;
    };

    await requireAuth(mockReq, mockRes, mockNext);
    assert.ok(authErrorPassed instanceof HttpError, 'Firebase token verification must reject invalid signature');
    // It should NOT fall back to legacy message "Your session is invalid or expired."
    assert.notEqual(
      authErrorPassed.message,
      'Your session is invalid or expired.',
      'Firebase token failure must not be masked as legacy JWT session expired error'
    );
    console.log('✓ Token type differentiation verified: Firebase tokens are not masked as legacy JWT errors');

    // 6. Clean up test data safely
    await pool.query('DELETE FROM users WHERE id IN ($1, $2)', [userId1, legacyUser.rows[0].id]);
    console.log('✓ Test data cleaned up safely');

    console.log('--- ALL FIREBASE AUTH TESTS PASSED ---');
  } catch (error) {
    console.error('Firebase Auth test failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

void runAuthTests();
