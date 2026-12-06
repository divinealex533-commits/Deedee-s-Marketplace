import { PrismaClient } from '@prisma/client';

// Reuse one client in development so hot reloads don't open new connections.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// The database sleeps when idle and can take a few seconds to wake: wait longer before giving up.
function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (!u.searchParams.has('connect_timeout')) u.searchParams.set('connect_timeout', '30');
    if (!u.searchParams.has('pool_timeout')) u.searchParams.set('pool_timeout', '30');
    return u.toString();
  } catch {
    return url;
  }
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: databaseUrl() });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
