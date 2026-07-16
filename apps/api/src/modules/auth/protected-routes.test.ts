import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { prismaTest, setupTestDatabase, teardownTestDatabase, resetTestDatabase } from '../../test/helpers';
import { hashPassword } from '../auth/auth.security';
import { createApp } from '../../index';

async function loginAs(role: 'ADMIN' | 'STAFF') {
  const user = await prismaTest.user.create({
    data: {
      name: role,
      email: `${role.toLowerCase()}-${Math.random().toString(36).slice(2)}@ex.com`,
      passwordHash: await hashPassword('long-enough-pass'),
      role,
    },
  });
  const app = createApp();
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: user.email, password: 'long-enough-pass' });
  return { app, agent, user };
}

describe('protected routes', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });
  afterAll(async () => {
    await teardownTestDatabase();
  });
  afterEach(async () => {
    await resetTestDatabase();
  });

  const app = createApp();

  it('health remains public', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
  });

  it('webhook acknowledges Pancake posts without auth', async () => {
    const res = await request(app).post('/webhook').send({ event_type: 'messaging' });
    expect(res.status).toBe(200);
  });

  it.each([
    '/api/products',
    '/api/conversations',
    '/api/logs',
    '/api/orders',
    '/api/pancake/pages',
  ])('unauthenticated %s → 401', async (path) => {
    const res = await request(app).get(path);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('staff session reaches operational route (not 401/403)', async () => {
    const { agent } = await loginAs('STAFF');
    const res = await agent.get('/api/products');
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });
});
