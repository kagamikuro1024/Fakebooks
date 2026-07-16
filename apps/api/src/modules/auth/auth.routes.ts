import { Router } from 'express';
import prisma from '../../lib/prisma';
import { ok, fail } from '../../lib/response';
import { requireAuth } from './auth.middleware';
import {
  login,
  logoutByToken,
  setSessionCookie,
  clearSessionCookie,
} from './auth.service';
import { SESSION_COOKIE_NAME } from './auth.security';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      return fail(res, 'INVALID_CREDENTIALS', 'Invalid email or password.', 401);
    }

    const result = await login(prisma, email, password);
    if (!result) {
      return fail(res, 'INVALID_CREDENTIALS', 'Invalid email or password.', 401);
    }

    setSessionCookie(res, result.token);
    return ok(res, result.user);
  } catch (e) {
    console.error('login error', e instanceof Error ? e.message : 'unknown');
    return fail(res, 'INTERNAL_ERROR', 'Unexpected error.', 500);
  }
});

authRouter.post('/logout', async (req, res) => {
  try {
    const raw = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    await logoutByToken(prisma, raw);
    clearSessionCookie(res);
    return res.status(204).send();
  } catch (e) {
    console.error('logout error', e instanceof Error ? e.message : 'unknown');
    clearSessionCookie(res);
    return res.status(204).send();
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  return ok(res, req.authUser);
});
