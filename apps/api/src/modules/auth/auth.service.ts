import type { PrismaClient, UserRole } from '@prisma/client';
import {
  hashPassword,
  normalizeEmail,
  generateSessionToken,
  hashToken,
  sessionExpiresAt,
  verifyPassword,
  MIN_PASSWORD_LENGTH,
  SESSION_DURATION_MS,
  SESSION_COOKIE_NAME,
  shouldUseSecureCookie,
} from './auth.security';
import type { AuthUser } from '../../types/express';
import type { Response, CookieOptions } from 'express';
import { env } from '../../config/env';

export type SafeUser = AuthUser;

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
} as const;

export function cookieOptions(maxAgeMs: number = SESSION_DURATION_MS): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
    secure: shouldUseSecureCookie(env.PUBLIC_BASE_URL),
  };
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE_NAME, token, cookieOptions());
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: shouldUseSecureCookie(env.PUBLIC_BASE_URL),
  });
}

export async function login(
  db: PrismaClient,
  email: string,
  password: string,
): Promise<{ user: SafeUser; token: string } | null> {
  const normalized = normalizeEmail(email);
  const user = await db.user.findUnique({ where: { email: normalized } });
  if (!user || !user.active) return null;
  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) return null;

  const token = generateSessionToken();
  await db.session.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: sessionExpiresAt(),
    },
  });

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      active: user.active,
    },
    token,
  };
}

export async function logoutByToken(db: PrismaClient, rawToken: string | undefined) {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await db.session.deleteMany({ where: { tokenHash } });
}

export async function createUser(
  db: PrismaClient,
  input: { name: string; email: string; password: string; role: UserRole },
): Promise<SafeUser> {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  if (!name) throw Object.assign(new Error('Name is required'), { code: 'VALIDATION_ERROR' });
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw Object.assign(new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`), {
      code: 'VALIDATION_ERROR',
    });
  }
  if (input.role !== 'ADMIN' && input.role !== 'STAFF') {
    throw Object.assign(new Error('Invalid role'), { code: 'VALIDATION_ERROR' });
  }

  const passwordHash = await hashPassword(input.password);
  try {
    return await db.user.create({
      data: { name, email, passwordHash, role: input.role, active: true },
      select: SAFE_USER_SELECT,
    });
  } catch (e: any) {
    if (e?.code === 'P2002') {
      throw Object.assign(new Error('Email already exists'), { code: 'EMAIL_ALREADY_EXISTS' });
    }
    throw e;
  }
}

export async function listUsers(db: PrismaClient) {
  return db.user.findMany({
    select: { ...SAFE_USER_SELECT, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
}

export async function setUserActive(
  db: PrismaClient,
  targetId: string,
  active: boolean,
  actorId: string,
): Promise<SafeUser> {
  if (!active && targetId === actorId) {
    throw Object.assign(new Error('Cannot deactivate your own account'), {
      code: 'CANNOT_DEACTIVATE_SELF',
    });
  }

  const existing = await db.user.findUnique({ where: { id: targetId }, select: SAFE_USER_SELECT });
  if (!existing) {
    throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND' });
  }

  if (!active) {
    const [user] = await db.$transaction([
      db.user.update({ where: { id: targetId }, data: { active: false }, select: SAFE_USER_SELECT }),
      db.session.deleteMany({ where: { userId: targetId } }),
    ]);
    return user;
  }

  return db.user.update({
    where: { id: targetId },
    data: { active: true },
    select: SAFE_USER_SELECT,
  });
}

export async function replacePassword(
  db: PrismaClient,
  targetId: string,
  newPassword: string,
): Promise<void> {
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    throw Object.assign(new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`), {
      code: 'VALIDATION_ERROR',
    });
  }

  const existing = await db.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!existing) {
    throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND' });
  }

  const passwordHash = await hashPassword(newPassword);
  await db.$transaction([
    db.user.update({ where: { id: targetId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId: targetId } }),
  ]);
}
