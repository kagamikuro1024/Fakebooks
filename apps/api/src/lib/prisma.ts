import { PrismaClient } from '@prisma/client';

// Mutable holder so tests can swap in prismaTest without fighting CJS module cache.
const holder: { client: PrismaClient } = {
  client: new PrismaClient(),
};

export function setPrismaClient(client: PrismaClient) {
  holder.client = client;
}

export function getPrismaClient(): PrismaClient {
  return holder.client;
}

// Proxy keeps `import prisma from ...` working while allowing runtime swap.
const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = holder.client as any;
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export { prisma };
export default prisma;
