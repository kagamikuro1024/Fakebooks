import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import { ok } from './lib/response';
import { productsRouter } from './modules/products/products.routes';
import { conversationsRouter, chatRouter } from './modules/conversations/conversations.routes';
import { logsRouter } from './modules/logs/logs.routes';
import { ordersRouter } from './modules/orders/orders.routes';
import { pancakeRouter, ensurePancakePageConfigsTable } from './modules/pancake/pancake.routes';
import { pancakePosRouter } from './modules/pancake/pancake-pos.routes';
import { startPancakePolling } from './modules/pancake/pancake.service';
import { ensureQuickReplyMediaTable } from './modules/pancake/quick-reply-media';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';
import { requireAuth } from './modules/auth/auth.middleware';
import { provisionInitialAdmin } from './modules/auth/auth.bootstrap';
import prisma from './lib/prisma';

export function createApp() {
  const app = express();

  app.use(
      cors({
        origin(origin, cb) {
          // Allow non-browser tools (no Origin) and the configured web origin only.
          if (!origin || origin === env.WEB_ORIGIN) return cb(null, true);
          return cb(null, false);
        },
        credentials: true,
      }),
    );
  app.use(express.json());
  app.use(cookieParser());

  const storagePath = path.join(__dirname, '../storage/products');
  if (!fs.existsSync(storagePath)) {
    fs.mkdirSync(storagePath, { recursive: true });
  }

  // Public static product images (cookies not required for <img> tags).
  app.use('/static', express.static(path.join(__dirname, '../storage')));

  app.get('/api/health', (_req, res) => {
    return ok(res, { status: 'healthy', env: env.AI_MODE });
  });

  app.post('/webhook', (_req, res) => res.sendStatus(200));

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);

  app.use('/api/products', requireAuth, productsRouter);
  app.use('/api/conversations', requireAuth, conversationsRouter);
  app.use('/api/chat', requireAuth, chatRouter);
  app.use('/api/logs', requireAuth, logsRouter);
  app.use('/api/orders', requireAuth, ordersRouter);
  app.use('/api/pancake', requireAuth, pancakeRouter);
  app.use('/api/pancake-pos', requireAuth, pancakePosRouter);

  return app;
}

async function bootstrap() {
  await ensurePancakePageConfigsTable();
  await ensureQuickReplyMediaTable();
  await provisionInitialAdmin(prisma, {
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    name: env.ADMIN_NAME,
  });

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`🚀 API Server running on port ${env.PORT}`);
    startPancakePolling();
  });
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('❌ API bootstrap failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
