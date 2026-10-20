import { randomBytes } from 'node:crypto';

// Unambiguous 32-character alphabet (no 0/O/1/I)
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generate a 4-character cryptographically secure random join code
 * from an unambiguous alphabet (combination of numbers and letters, excluding 0, O, 1, I).
 */
export function generateJoinCode(length: number = 4): string {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

/**
 * Check if a URL has a valid http/https scheme, rejecting javascript: and data:
 */
export function isValidHttpUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Normalizes user-entered URLs by adding https:// if the user omitted the protocol.
 * Returns null if empty or if scheme is invalid/unsupported (e.g. javascript:).
 */
export function normalizeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? trimmed : null;
    } catch {
      return null;
    }
  }
  const withProto = `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? withProto : null;
  } catch {
    return null;
  }
}

/**
 * Convert a Date object or date string to YYYY-MM-DD
 */
export function parseDateOnly(dateVal: string | Date): string {
  if (typeof dateVal === 'string') {
    return dateVal.slice(0, 10);
  }
  if (dateVal instanceof Date) {
    const y = dateVal.getFullYear();
    const m = String(dateVal.getMonth() + 1).padStart(2, '0');
    const d = String(dateVal.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(dateVal).slice(0, 10);
}

/**
 * Determine current Day N (1-indexed) based on start_date and duration
 */
export function getCurrentDayNumber(startDate: string | Date, durationDays: number): number {
  const dateStr = parseDateOnly(startDate);
  const [y, m, d] = dateStr.split('-').map(Number);
  const startUtc = Date.UTC(y, m - 1, d);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((todayUtc - startUtc) / 86400000) + 1;
  return Math.max(1, Math.min(durationDays, diffDays));
}
