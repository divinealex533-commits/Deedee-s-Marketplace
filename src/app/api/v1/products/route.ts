import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { authenticate, ok, toNaira } from '@/lib/api';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-dynamic';

/** GET /api/v1/products — every active product with price and stock. Optional ?platform=Instagram &category_id=… &in_stock=true */
export async function GET(req: NextRequest) {
  const auth = await authenticate(req);
  if ('error' in auth) return auth.error;

  const platform = req.nextUrl.searchParams.get('platform') ?? undefined;
  const categoryId = req.nextUrl.searchParams.get('category_id') ?? undefined;
  const inStockOnly = req.nextUrl.searchParams.get('in_stock') === 'true';
  const base = SITE_URL;

  const listings = await prisma.listing.findMany({
    where: { active: true, ...(platform ? { platform } : {}), ...(categoryId ? { categoryId } : {}) },
    include: { _count: { select: { credentials: { where: { status: 'AVAILABLE' } } } }, category: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  });

  const products = listings
    .map((l) => ({
      id: l.id,
      title: l.title,
      platform: l.platform,
      description: l.description,
      price: toNaira(l.price),
      currency: 'NGN',
      stock: l.supplier ? l.supplierStock : l._count.credentials,
      category: l.category ? { id: l.category.id, name: l.category.name } : null,
      // Supplier products are bought by quantity only and may take a moment to deliver
      pick_items: !l.supplier,
      delivery: l.supplier ? 'automatic' : 'instant',
      image_url: l.imageAt ? `${base}/api/listings/${l.id}/image?v=${l.imageAt.getTime()}` : null,
      created_at: l.createdAt.toISOString(),
    }))
    .filter((p) => !inStockOnly || p.stock > 0);

  return ok(products);
}
