import { initializeApp, cert, getApps, type App } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';

let appInstance: App | null = null;
let authInstance: Auth | null = null;

function sanitizeServiceAccountJson(rawInput?: string): Record<string, any> | null {
  if (!rawInput) return null;
  let raw = rawInput.trim();
  if (!raw) return null;

  // 1. Strip surrounding single or double quotes added by some environment wrappers
  if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"'))) {
    raw = raw.slice(1, -1).trim();
  }

  // 2. Decode base64 if provided in base64 format
  if (!raw.startsWith('{') && raw.length > 50) {
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        raw = decoded;
      }
    } catch {
      // Not base64, proceed with raw
    }
  }

  try {
    const parsed = JSON.parse(raw);
    // Unescape literal \n in private_key if needed
    if (parsed.private_key && typeof parsed.private_key === 'string' && parsed.private_key.includes('\\n')) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return parsed;
  } catch (err) {
    console.error('[AUTH ERROR] Failed to parse FIREBASE_SERVICE_ACCOUNT JSON:', err);
    return null;
  }
}

export function isFirebaseConfigured(): boolean {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const parsed = sanitizeServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT);
    if (parsed?.project_id && parsed?.client_email && parsed?.private_key) {
      return true;
    }
  }

  return Boolean(
    (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
}

export function getFirebaseProjectId(): string | null {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const parsed = sanitizeServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT);
    return parsed?.project_id || null;
  }
  return null;
}

export function getFirebaseAdminAuth(): Auth {
  if (authInstance) return authInstance;

  if (getApps().length > 0) {
    appInstance = getApps()[0]!;
    authInstance = getAuth(appInstance);
    return authInstance;
  }

  // 1. Check for single JSON string in FIREBASE_SERVICE_ACCOUNT
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const parsed = sanitizeServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT);
    if (!parsed) {
      throw new Error(
        'Invalid JSON format in FIREBASE_SERVICE_ACCOUNT environment variable. Please check your Railway variables.'
      );
    }
    appInstance = initializeApp({
      credential: cert(parsed),
      projectId: parsed.project_id,
    });
    authInstance = getAuth(appInstance);
    return authInstance;
  }

  // 2. Check for discrete environment variables
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (projectId && clientEmail && privateKey) {
    if (privateKey.includes('\\n')) {
      privateKey = privateKey.replace(/\\n/g, '\n');
    }

    appInstance = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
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
