import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { prismaTest, setupTestDatabase, teardownTestDatabase, resetTestDatabase } from '../../test/helpers';
import { provisionInitialAdmin } from './auth.bootstrap';
import { verifyPassword } from './auth.security';

describe('auth.bootstrap', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  afterEach(async () => {
    await resetTestDatabase();
  });

  it('creates active admin when none exists', async () => {
    const result = await provisionInitialAdmin(prismaTest, {
      email: ' Admin@Example.com ',
      password: 'long-enough-pass',
      name: undefined,
    });
    expect(result).toBe('created');
    const admin = await prismaTest.user.findFirst({ where: { role: 'ADMIN' } });
    expect(admin?.email).toBe('admin@example.com');
    expect(admin?.name).toBe('Administrator');
    expect(admin?.active).toBe(true);
    expect(await verifyPassword(admin!.passwordHash, 'long-enough-pass')).toBe(true);
  });

  it('does not overwrite existing admin', async () => {
    await provisionInitialAdmin(prismaTest, {
      email: 'first@example.com',
      password: 'long-enough-pass',
    });
    const result = await provisionInitialAdmin(prismaTest, {
      email: 'second@example.com',
      password: 'another-long-pass',
      name: 'Other',
    });
    expect(result).toBe('skipped');
    expect(await prismaTest.user.count()).toBe(1);
    const admin = await prismaTest.user.findFirst({ where: { role: 'ADMIN' } });
    expect(admin?.email).toBe('first@example.com');
  });

  it('requires bootstrap values when only staff exists', async () => {
    await prismaTest.user.create({
      data: {
        name: 'Staff',
        email: 'staff@example.com',
        passwordHash: 'x',
        role: 'STAFF',
      },
    });
    await expect(
      provisionInitialAdmin(prismaTest, { email: '', password: '' }),
    ).rejects.toThrow(/ADMIN_EMAIL/);
  });

  it('rejects short password', async () => {
    await expect(
      provisionInitialAdmin(prismaTest, {
        email: 'a@b.com',
        password: 'short',
      }),
    ).rejects.toThrow(/12/);
  });
});
