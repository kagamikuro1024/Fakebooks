import type { Request, Response, NextFunction } from 'express';
import prisma from '../../lib/prisma';
import { fail } from '../../lib/response';
import type { AuthUser } from '../../types/express';
import { hashToken, SESSION_COOKIE_NAME } from './auth.security';
import type { UserRole } from '@prisma/client';

function toAuthUser(user: {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
}): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
  };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const raw = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!raw) {
    return fail(res, 'UNAUTHENTICATED', 'Authentication required.', 401);
  }

  const tokenHash = hashToken(raw);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session) {
    return fail(res, 'UNAUTHENTICATED', 'Authentication required.', 401);
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return fail(res, 'UNAUTHENTICATED', 'Authentication required.', 401);
  }

  if (!session.user.active) {
    return fail(res, 'UNAUTHENTICATED', 'Authentication required.', 401);
  }

  req.authUser = toAuthUser(session.user);
  return next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return fail(res, 'UNAUTHENTICATED', 'Authentication required.', 401);
    }
    if (!roles.includes(req.authUser.role)) {
      return fail(res, 'FORBIDDEN', 'Insufficient permissions.', 403);
    }
    return next();
  };
}

export { toAuthUser };
