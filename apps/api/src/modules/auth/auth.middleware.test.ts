import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { vi } from 'vitest';
import { prismaTest, setupTestDatabase, teardownTestDatabase, resetTestDatabase } from '../../test/helpers';
import { requireAuth, requireRole } from './auth.middleware';
import {
  generateSessionToken,
  hashToken,
  sessionExpiresAt,
  hashPassword,
  SESSION_COOKIE_NAME,
} from './auth.security';

function mockRes() {
  const res: Partial<Response> & { statusCode?: number; body?: any } = {};
  res.status = vi.fn(function (this: any, code: number) {
    this.statusCode = code;
    return this;
  }) as any;
  res.json = vi.fn(function (this: any, body: any) {
    this.body = body;
    return this;
  }) as any;
  return res as Response & { statusCode?: number; body?: any };
}

async function seedUserAndSession(opts?: {
  active?: boolean;
  role?: 'ADMIN' | 'STAFF';
  expired?: boolean;
}) {
  const user = await prismaTest.user.create({
    data: {
      name: 'Test',
      email: `u-${Math.random().toString(36).slice(2)}@ex.com`,
      passwordHash: await hashPassword('long-enough-pass'),
      role: opts?.role ?? 'STAFF',
      active: opts?.active ?? true,
    },
  });
  const token = generateSessionToken();
  await prismaTest.session.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: opts?.expired
        ? new Date(Date.now() - 1000)
        : sessionExpiresAt(),
    },
  });
  return { user, token };
}

describe('auth.middleware', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });
  afterAll(async () => {
    await teardownTestDatabase();
  });
  afterEach(async () => {
    await resetTestDatabase();
  });

  it('missing cookie → 401', async () => {
    const req = { cookies: {} } as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect(next).not.toHaveBeenCalled();
  });

  it('unknown token → 401', async () => {
    const req = { cookies: { [SESSION_COOKIE_NAME]: 'nope' } } as any;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('expired token → 401 and deleted', async () => {
    const { token } = await seedUserAndSession({ expired: true });
    const req = { cookies: { [SESSION_COOKIE_NAME]: token } } as any;
    const res = mockRes();
    await requireAuth(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(await prismaTest.session.count()).toBe(0);
  });

  it('inactive user → 401', async () => {
    const { token } = await seedUserAndSession({ active: false });
    const req = { cookies: { [SESSION_COOKIE_NAME]: token } } as any;
    const res = mockRes();
    await requireAuth(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('valid token attaches safe user fields', async () => {
    const { user, token } = await seedUserAndSession({ role: 'ADMIN' });
    const req = { cookies: { [SESSION_COOKIE_NAME]: token } } as any;
    const res = mockRes();
    const next = vi.fn();
    await requireAuth(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.authUser).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      role: 'ADMIN',
      active: true,
    });
    expect(req.authUser).not.toHaveProperty('passwordHash');
  });

  it('requireRole ADMIN blocks staff', async () => {
    const req = { authUser: { id: '1', name: 'S', email: 's@e.com', role: 'STAFF', active: true } } as any;
    const res = mockRes();
    const next = vi.fn();
    requireRole('ADMIN')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(next).not.toHaveBeenCalled();
  });

  it('requireRole ADMIN allows admin', async () => {
    const req = { authUser: { id: '1', name: 'A', email: 'a@e.com', role: 'ADMIN', active: true } } as any;
    const res = mockRes();
    const next = vi.fn();
    requireRole('ADMIN')(req, res, next);
    expect(next).toHaveBeenCalled();
  });
});
