import { describe, beforeAll, afterAll, afterEach, it, expect } from 'vitest';
import { prismaTest, setupTestDatabase, teardownTestDatabase, resetTestDatabase } from '../../test/helpers';

describe('auth model', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  afterEach(async () => {
    await resetTestDatabase();
  });

  it('UserRole enum, User and Session models exist and relate', async () => {
    const user = await prismaTest.user.create({
      data: {
        name: 'Admin',
        email: 'admin@example.com',
        passwordHash: 'hash',
        role: 'ADMIN',
      },
    });

    const session = await prismaTest.session.create({
      data: {
        userId: user.id,
        tokenHash: 'tokenhash',
        expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
      },
    });

    expect(session.userId).toBe(user.id);

    const withUser = await prismaTest.session.findUnique({
      where: { id: session.id },
      include: { user: true },
    });

    expect(withUser?.user.email).toBe('admin@example.com');
  });
});
