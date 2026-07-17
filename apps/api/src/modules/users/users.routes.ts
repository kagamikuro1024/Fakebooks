import { Router } from 'express';
import type { UserRole } from '@prisma/client';
import prisma from '../../lib/prisma';
import { ok, fail } from '../../lib/response';
import { requireAuth, requireRole } from '../auth/auth.middleware';
import {
  listUsers,
  createUser,
  setUserActive,
  replacePassword,
} from '../auth/auth.service';

export const usersRouter = Router();

usersRouter.use(requireAuth, requireRole('ADMIN'));

usersRouter.get('/', async (_req, res) => {
  try {
    const users = await listUsers(prisma);
    return ok(res, users);
  } catch (e) {
    console.error('list users', e instanceof Error ? e.message : 'unknown');
    return fail(res, 'INTERNAL_ERROR', 'Unexpected error.', 500);
  }
});

usersRouter.post('/', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role as UserRole;

    const user = await createUser(prisma, { name, email, password, role });
    return ok(res, user, 201);
  } catch (e: any) {
    if (e?.code === 'EMAIL_ALREADY_EXISTS') {
      return fail(res, 'EMAIL_ALREADY_EXISTS', e.message, 409);
    }
    if (e?.code === 'VALIDATION_ERROR') {
      return fail(res, 'VALIDATION_ERROR', e.message, 400);
    }
    console.error('create user', e instanceof Error ? e.message : 'unknown');
    return fail(res, 'INTERNAL_ERROR', 'Unexpected error.', 500);
  }
});

usersRouter.patch('/:id/status', async (req, res) => {
  try {
    const active = req.body?.active;
    if (typeof active !== 'boolean') {
      return fail(res, 'VALIDATION_ERROR', 'active must be a boolean.', 400);
    }
    const user = await setUserActive(prisma, req.params.id, active, req.authUser!.id);
    return ok(res, user);
  } catch (e: any) {
    if (e?.code === 'CANNOT_DEACTIVATE_SELF') {
      return fail(res, 'CANNOT_DEACTIVATE_SELF', e.message, 409);
    }
    if (e?.code === 'NOT_FOUND') {
      return fail(res, 'NOT_FOUND', e.message, 404);
    }
    console.error('set status', e instanceof Error ? e.message : 'unknown');
    return fail(res, 'INTERNAL_ERROR', 'Unexpected error.', 500);
  }
});

usersRouter.patch('/:id/password', async (req, res) => {
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    await replacePassword(prisma, req.params.id, password);
    return ok(res, { ok: true });
  } catch (e: any) {
    if (e?.code === 'VALIDATION_ERROR') {
      return fail(res, 'VALIDATION_ERROR', e.message, 400);
    }
    if (e?.code === 'NOT_FOUND') {
      return fail(res, 'NOT_FOUND', e.message, 404);
    }
    console.error('replace password', e instanceof Error ? e.message : 'unknown');
    return fail(res, 'INTERNAL_ERROR', 'Unexpected error.', 500);
  }
});
