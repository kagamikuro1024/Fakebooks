import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { prismaTest, setupTestDatabase, teardownTestDatabase, resetTestDatabase } from '../../test/helpers';
import { hashPassword, SESSION_COOKIE_NAME, SESSION_DURATION_MS } from './auth.security';
import { createApp } from '../../index';

async function createUser(role: 'ADMIN' | 'STAFF' = 'ADMIN', active = true) {
  return prismaTest.user.create({
    data: {
      name: role === 'ADMIN' ? 'Admin' : 'Staff',
      email: `${role.toLowerCase()}-${Math.random().toString(36).slice(2)}@ex.com`,
      passwordHash: await hashPassword('long-enough-pass'),
      role,
      active,
    },
  });
}

describe('auth.routes', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  });
  afterAll(async () => {
    await teardownTestDatabase();
  });
  afterEach(async () => {
    await resetTestDatabase();
  });

  it('login sets cookie and returns safe user', async () => {
    const user = await createUser('ADMIN');
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'long-enough-pass' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      id: user.id,
      email: user.email,
      role: 'ADMIN',
      active: true,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenHash/);
    const setCookie = res.headers['set-cookie'] as string[] | string;
    const cookie = Array.isArray(setCookie) ? setCookie.join(';') : setCookie;
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie.toLowerCase()).toMatch(/samesite=lax/);
    expect(cookie).toMatch(new RegExp(`Max-Age=${Math.floor(SESSION_DURATION_MS / 1000)}`, 'i'));
  });

  it('wrong password / unknown / inactive → same 401', async () => {
    const user = await createUser('STAFF');
    const inactive = await createUser('STAFF', false);

    for (const body of [
      { email: user.email, password: 'wrong-password-x' },
      { email: 'nobody@ex.com', password: 'long-enough-pass' },
      { email: inactive.email, password: 'long-enough-pass' },
    ]) {
      const res = await request(app).post('/api/auth/login').send(body);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
  });

  it('/me returns user or 401', async () => {
    const user = await createUser();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: user.email, password: 'long-enough-pass' });
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(user.email);

    const bare = await request(app).get('/api/auth/me');
    expect(bare.status).toBe(401);
  });

  it('logout clears session and cookie; safe on missing', async () => {
    const user = await createUser();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: user.email, password: 'long-enough-pass' });
    expect(await prismaTest.session.count()).toBe(1);

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(204);
    expect(await prismaTest.session.count()).toBe(0);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);

    const again = await request(app).post('/api/auth/logout');
    expect(again.status).toBe(204);
  });
});
