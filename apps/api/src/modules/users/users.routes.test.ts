import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { prismaTest, setupTestDatabase, teardownTestDatabase, resetTestDatabase } from '../../test/helpers';
import { hashPassword, verifyPassword } from '../auth/auth.security';
import { createApp } from '../../index';

async function adminAgent() {
  const user = await prismaTest.user.create({
    data: {
      name: 'Admin',
      email: `admin-${Math.random().toString(36).slice(2)}@ex.com`,
      passwordHash: await hashPassword('long-enough-pass'),
      role: 'ADMIN',
    },
  });
  const app = createApp();
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: user.email, password: 'long-enough-pass' });
  return { app, agent, user };
}

describe('users.routes', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });
  afterAll(async () => {
    await teardownTestDatabase();
  });
  afterEach(async () => {
    await resetTestDatabase();
  });

  it('lists users without password hashes', async () => {
    const { agent, user } = await adminAgent();
    const res = await agent.get('/api/users');
    expect(res.status).toBe(200);
    expect(res.body.data.some((u: any) => u.id === user.id)).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash/);
  });

  it('creates ADMIN/STAFF with normalization; rejects short pw and duplicate', async () => {
    const { agent } = await adminAgent();
    const created = await agent.post('/api/users').send({
      name: '  Staff One ',
      email: ' Staff.One@Example.com ',
      password: 'long-enough-pass',
      role: 'STAFF',
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: 'Staff One',
      email: 'staff.one@example.com',
      role: 'STAFF',
      active: true,
    });

    const short = await agent.post('/api/users').send({
      name: 'X',
      email: 'x@ex.com',
      password: 'short',
      role: 'STAFF',
    });
    expect(short.status).toBe(400);

    const badRole = await agent.post('/api/users').send({
      name: 'X',
      email: 'y@ex.com',
      password: 'long-enough-pass',
      role: 'SUPER',
    });
    expect(badRole.status).toBe(400);

    const dup = await agent.post('/api/users').send({
      name: 'Dup',
      email: 'staff.one@example.com',
      password: 'long-enough-pass',
      role: 'ADMIN',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('staff gets 403 on /api/users', async () => {
    const staff = await prismaTest.user.create({
      data: {
        name: 'S',
        email: `s-${Math.random().toString(36).slice(2)}@ex.com`,
        passwordHash: await hashPassword('long-enough-pass'),
        role: 'STAFF',
      },
    });
    const app = createApp();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: staff.email, password: 'long-enough-pass' });
    const res = await agent.get('/api/users');
    expect(res.status).toBe(403);
  });

  it('deactivate revokes sessions; cannot self-deactivate; activate works', async () => {
    const { agent, user: admin } = await adminAgent();
    const staff = await prismaTest.user.create({
      data: {
        name: 'S',
        email: `s-${Math.random().toString(36).slice(2)}@ex.com`,
        passwordHash: await hashPassword('long-enough-pass'),
        role: 'STAFF',
      },
    });
    const staffAgent = request.agent(createApp());
    await staffAgent.post('/api/auth/login').send({ email: staff.email, password: 'long-enough-pass' });
    expect(await prismaTest.session.count({ where: { userId: staff.id } })).toBe(1);

    const self = await agent.patch(`/api/users/${admin.id}/status`).send({ active: false });
    expect(self.status).toBe(409);
    expect(self.body.error.code).toBe('CANNOT_DEACTIVATE_SELF');

    const off = await agent.patch(`/api/users/${staff.id}/status`).send({ active: false });
    expect(off.status).toBe(200);
    expect(off.body.data.active).toBe(false);
    expect(await prismaTest.session.count({ where: { userId: staff.id } })).toBe(0);

    const missing = await agent
      .patch(`/api/users/00000000-0000-0000-0000-000000000000/status`)
      .send({ active: false });
    expect(missing.status).toBe(404);

    const on = await agent.patch(`/api/users/${staff.id}/status`).send({ active: true });
    expect(on.status).toBe(200);
    expect(on.body.data.active).toBe(true);
  });

  it('password replace hashes, revokes sessions, rejects old password', async () => {
    const { agent } = await adminAgent();
    const staff = await prismaTest.user.create({
      data: {
        name: 'S',
        email: `s-${Math.random().toString(36).slice(2)}@ex.com`,
        passwordHash: await hashPassword('long-enough-pass'),
        role: 'STAFF',
      },
    });
    await request.agent(createApp()).post('/api/auth/login').send({
      email: staff.email,
      password: 'long-enough-pass',
    });
    expect(await prismaTest.session.count({ where: { userId: staff.id } })).toBe(1);

    const short = await agent.patch(`/api/users/${staff.id}/password`).send({ password: 'short' });
    expect(short.status).toBe(400);

    const ok = await agent.patch(`/api/users/${staff.id}/password`).send({ password: 'brand-new-pass1' });
    expect(ok.status).toBe(200);
    expect(await prismaTest.session.count({ where: { userId: staff.id } })).toBe(0);

    const refreshed = await prismaTest.user.findUniqueOrThrow({ where: { id: staff.id } });
    expect(await verifyPassword(refreshed.passwordHash, 'brand-new-pass1')).toBe(true);
    expect(await verifyPassword(refreshed.passwordHash, 'long-enough-pass')).toBe(false);
  });
});
