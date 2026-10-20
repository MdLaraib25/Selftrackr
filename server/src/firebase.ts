import { initializeApp, cert, getApps, type App } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';

let appInstance: App | null = null;
let authInstance: Auth | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT ||
    (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
}

export function getFirebaseAdminAuth(): Auth {
  if (authInstance) return authInstance;

  if (getApps().length > 0) {
    appInstance = getApps()[0]!;
    authInstance = getAuth(appInstance);
    return authInstance;
  }

  // 1. Check for single JSON string in FIREBASE_SERVICE_ACCOUNT
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      appInstance = initializeApp({
        credential: cert(parsed),
      });
      authInstance = getAuth(appInstance);
      return authInstance;
    } catch (err) {
      console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT JSON:', err);
      throw new Error('Invalid JSON format in FIREBASE_SERVICE_ACCOUNT environment variable.');
    }
  }

  // 2. Check for discrete environment variables
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (projectId && clientEmail && privateKey) {
    // Unescape literal \n in private key if present from environment string
    if (privateKey.includes('\\n')) {
      privateKey = privateKey.replace(/\\n/g, '\n');
    }

    appInstance = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
    authInstance = getAuth(appInstance);
    return authInstance;
  }

  // 3. Fallback to default application credentials if available
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    appInstance = initializeApp();
    authInstance = getAuth(appInstance);
    return authInstance;
  }

  throw new Error(
    'Firebase Admin is not configured. Set FIREBASE_SERVICE_ACCOUNT or (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) in your environment variables.'
  );
}

export async function verifyFirebaseToken(idToken: string): Promise<DecodedIdToken> {
  const auth = getFirebaseAdminAuth();
  return auth.verifyIdToken(idToken, true);
}
