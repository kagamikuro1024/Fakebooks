import * as dotenv from 'dotenv';
import * as path from 'path';
import { z } from 'zod';

// Load environment variables from the single root .env file.
const ROOT_ENV_PATH = path.join(__dirname, '../../../../.env');
dotenv.config({ path: ROOT_ENV_PATH, override: true });

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().default(4000),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:4000'),
  AI_MODE: z.enum(['mock', 'live']).default('mock'),
  AI_BASE_URL: z.string().url().default('http://localhost:8000'),
  AI_API_KEY: z.string().optional().default('mock_key'),
  AI_TIMEOUT_MS: z.coerce.number().default(45000),
  AI_IMAGE_TIMEOUT_MS: z.coerce.number().default(60000),
  AI_MIN_CONFIDENCE: z.coerce.number().default(0.65),
  AI_HISTORY_LIMIT: z.coerce.number().default(10),
  ORDER_FLOW_ENABLED: z.enum(['true', 'false']).optional().default('true'),
  SERPAPI_API_KEY: z.string().optional().default(''),
  SERPAPI_MAPS_TIMEOUT_MS: z.coerce.number().optional().default(10000),
  PANCAKE_PAGE_ID: z.coerce.string().optional().default(''),
  PANCAKE_PAGE_ACCESS_TOKEN: z.string().optional().default(''),
  PANCAKE_ACCESS_TOKEN: z.string().optional().default(''),
  PANCAKE_PAGES_JSON: z.string().optional().default(''),
  PANCAKE_PRODUCT_CODE: z.string().optional().default(''),
  PANCAKE_PRODUCT_JSON: z.string().optional().default(''),
  PANCAKE_POLLING_ENABLED: z.enum(['true', 'false']).optional().default('false'),
  PANCAKE_POLL_INTERVAL_MS: z.coerce.number().optional().default(10000),
  PANCAKE_PROCESS_BACKLOG: z.enum(['true', 'false']).optional().default('false'),
  PANCAKE_CHANNEL_NAME: z.string().optional().default('pancake'),
  PANCAKE_REPLY_ENABLED: z.enum(['true', 'false']).optional().default('true'),
  PANCAKE_ASYNC_ACK_ENABLED: z.enum(['true', 'false']).optional().default('false'),
  PANCAKE_ASYNC_ACK_DELAY_MS: z.coerce.number().optional().default(2500),
  PANCAKE_ASYNC_ACK_MESSAGE: z.string().optional().default('Dạ em đang kiểm tra thông tin cho mình, chờ em một chút nhé ạ.'),
  PANCAKE_NEED_ASSISTANCE_TAG_ID: z.string().optional().default(''),
  PANCAKE_NEED_ASSISTANCE_TAG_NAME: z.string().optional().default('Need assistance'),
  PANCAKE_POS_API_KEY: z.string().optional().default(''),
  PANCAKE_POS_SHOP_ID: z.coerce.string().optional().default(''),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  ADMIN_EMAIL: z.string().optional().default(''),
  ADMIN_PASSWORD: z.string().optional().default(''),
  ADMIN_NAME: z.string().optional().default('Administrator'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
