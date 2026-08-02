import { createHash, randomBytes } from 'crypto';
import * as argon2 from 'argon2';

export const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
export const SESSION_COOKIE_NAME = 'fakebook_session';
export const MIN_PASSWORD_LENGTH = 12;

export function shouldUseSecureCookie(publicBaseUrl: string): boolean {
  return new URL(publicBaseUrl).protocol === 'https:';
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function sessionExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + SESSION_DURATION_MS);
}
