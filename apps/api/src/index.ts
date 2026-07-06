import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import { ok } from './lib/response';
import { productsRouter } from './modules/products/products.routes';
import { conversationsRouter, chatRouter } from './modules/conversations/conversations.routes';
import { logsRouter } from './modules/logs/logs.routes';
import { ordersRouter } from './modules/orders/orders.routes';
import { startPancakePolling } from './modules/pancake/pancake.service';

const app = express();

app.use(cors());
app.use(express.json());

// Ensure storage directory exists
const storagePath = path.join(__dirname, '../storage/products');
if (!fs.existsSync(storagePath)) {
  fs.mkdirSync(storagePath, { recursive: true });
}

// Serve uploaded images statically
app.use('/static', express.static(path.join(__dirname, '../storage')));

app.use('/api/products', productsRouter);
app.use('/api/conversations', conversationsRouter);
app.use('/api/chat', chatRouter);
app.use('/api/logs', logsRouter);
app.use('/api/orders', ordersRouter);

app.get('/api/health', (req, res) => {
  return ok(res, { status: 'healthy', env: env.AI_MODE });
});

app.listen(env.PORT, () => {
  console.log(`🚀 API Server running on port ${env.PORT}`);
  startPancakePolling();
});
