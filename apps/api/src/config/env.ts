import dotenv from 'dotenv';
import path from 'path';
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
  AI_TIMEOUT_MS: z.coerce.number().default(15000),
  AI_IMAGE_TIMEOUT_MS: z.coerce.number().default(60000),
  AI_MIN_CONFIDENCE: z.coerce.number().default(0.65),
  AI_HISTORY_LIMIT: z.coerce.number().default(10),
  PANCAKE_PAGE_ID: z.coerce.string().optional().default(''),
  PANCAKE_PAGE_ACCESS_TOKEN: z.string().optional().default(''),
  PANCAKE_ACCESS_TOKEN: z.string().optional().default(''),
  PANCAKE_POLLING_ENABLED: z.enum(['true', 'false']).optional().default('false'),
  PANCAKE_POLL_INTERVAL_MS: z.coerce.number().optional().default(10000),
  PANCAKE_CHANNEL_NAME: z.string().optional().default('pancake'),
  PANCAKE_REPLY_ENABLED: z.enum(['true', 'false']).optional().default('true'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
