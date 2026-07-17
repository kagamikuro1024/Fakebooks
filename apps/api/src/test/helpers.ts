import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';
import { setPrismaClient } from '../lib/prisma';

const testDatabaseUrl = env.DATABASE_URL.replace(/\?schema=[^&]*/, '') + '_test?schema=public';

export const prismaTest = new PrismaClient({
  datasources: {
    db: { url: testDatabaseUrl },
  },
});

export async function setupTestDatabase() {
  setPrismaClient(prismaTest);
  await prismaTest.$connect();
}

export async function teardownTestDatabase() {
  await prismaTest.$disconnect();
}

export async function resetTestDatabase() {
  await prismaTest.$executeRawUnsafe(`TRUNCATE TABLE sessions, users RESTART IDENTITY CASCADE;`);
}
