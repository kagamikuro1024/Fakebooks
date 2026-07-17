import type { PrismaClient } from '@prisma/client';
import { hashPassword, normalizeEmail, MIN_PASSWORD_LENGTH } from './auth.security';

export interface BootstrapAdminConfig {
  email?: string;
  password?: string;
  name?: string;
}

export async function provisionInitialAdmin(
  db: PrismaClient,
  config: BootstrapAdminConfig,
): Promise<'created' | 'skipped'> {
  const adminCount = await db.user.count({ where: { role: 'ADMIN' } });
  if (adminCount > 0) return 'skipped';

  const email = config.email?.trim() ?? '';
  const password = config.password ?? '';
  const name = (config.name?.trim() || 'Administrator');

  if (!email || !password) {
    throw new Error(
      'No administrator exists. Set ADMIN_EMAIL and ADMIN_PASSWORD (min 12 chars) to provision the first admin.',
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }

  await db.user.create({
    data: {
      name,
      email: normalizeEmail(email),
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
      active: true,
    },
  });

  return 'created';
}
