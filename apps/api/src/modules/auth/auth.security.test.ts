import { describe, it, expect } from 'vitest';
import {
  normalizeEmail,
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashToken,
  sessionExpiresAt,
  shouldUseSecureCookie,
  SESSION_DURATION_MS,
} from './auth.security';

describe('auth.security', () => {
  it('trims and lowercases email', () => {
    expect(normalizeEmail('  Admin@Example.COM ')).toBe('admin@example.com');
  });

  it('hashes password differently from plaintext and verifies', async () => {
    const password = 'super-secret-12';
    const hash = await hashPassword(password);
    expect(hash).not.toBe(password);
    expect(await verifyPassword(hash, password)).toBe(true);
  });

  it('rejects wrong password', async () => {
    const hash = await hashPassword('super-secret-12');
    expect(await verifyPassword(hash, 'wrong-password-x')).toBe(false);
  });

  it('generates distinct session tokens', () => {
    expect(generateSessionToken()).not.toBe(generateSessionToken());
  });

  it('hashes token with deterministic SHA-256 different from raw', () => {
    const token = 'opaque-token-value';
    const a = hashToken(token);
    const b = hashToken(token);
    expect(a).toBe(b);
    expect(a).not.toBe(token);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
  });

  it('expiry is exactly eight hours from supplied clock', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const expires = sessionExpiresAt(now);
    expect(expires.getTime() - now.getTime()).toBe(SESSION_DURATION_MS);
    expect(SESSION_DURATION_MS).toBe(8 * 60 * 60 * 1000);
  });

  it('only marks cookies secure when the public site uses HTTPS', () => {
    expect(shouldUseSecureCookie('https://shop.example.com')).toBe(true);
    expect(shouldUseSecureCookie('http://54.169.247.236:7860')).toBe(false);
  });
});
