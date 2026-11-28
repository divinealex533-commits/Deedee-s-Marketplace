import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { authenticate, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/categories — categories with how many active products each has. Filter products with ?category_id=. */
export async function GET(req: NextRequest) {
  const auth = await authenticate(req);
  if ('error' in auth) return auth.error;
  const cats = await prisma.category.findMany({
    orderBy: [{ order: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, emoji: true, _count: { select: { listings: { where: { active: true } } } } },
  });
  return ok(cats.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji || null, product_count: c._count.listings })));
}
