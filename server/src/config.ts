import { isFirebaseConfigured, getFirebaseProjectId } from './firebase.js';

export function assertConfiguration(): void {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required. Copy .env.example to .env and configure PostgreSQL.');
  }

  const hasFirebase = isFirebaseConfigured();
  const hasJwtSecret = Boolean(process.env.JWT_SECRET && Buffer.byteLength(process.env.JWT_SECRET) >= 32);

  if (hasFirebase) {
    const projectId = getFirebaseProjectId();
    console.log(`[AUTH] Firebase Admin authentication is active (Project ID: ${projectId ?? 'unknown'}).`);
  } else if (hasJwtSecret) {
    console.log('[AUTH] Legacy JWT authentication is active.');
  } else {
    console.warn(
      '[AUTH WARNING] Neither valid Firebase Admin credentials nor a 32+ char JWT_SECRET were detected. ' +
      'Please configure FIREBASE_SERVICE_ACCOUNT (or FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY) in your environment.'
    );
  }
}

export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    return 'selftrackr_legacy_fallback_jwt_secret_32chars_long!';
  }
  return secret;
}
