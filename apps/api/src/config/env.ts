import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load environmental variables from root .env
dotenv.config({ path: path.join(__dirname, '../../../../.env') });

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().default(4000),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:4000'),
  AI_MODE: z.enum(['mock', 'live']).default('mock'),
  AI_BASE_URL: z.string().url().default('http://localhost:5000'),
  AI_API_KEY: z.string().optional().default('mock_key'),
  AI_TIMEOUT_MS: z.coerce.number().default(15000),
  AI_MIN_CONFIDENCE: z.coerce.number().default(0.65),
  AI_HISTORY_LIMIT: z.coerce.number().default(10),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
