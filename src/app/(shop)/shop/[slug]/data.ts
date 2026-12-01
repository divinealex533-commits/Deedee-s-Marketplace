import { prisma } from '@/lib/db';
import { isProhibitedListing } from '@/lib/listingPolicy';
import { ratingsByListing } from '@/lib/reviews';
import type { ShopItem } from './ShopProducts';

/** A shop's products in stock (never fraud or abuse tools). */
export async function shopItems(sellerId: string, open: boolean): Promise<ShopItem[]> {
  if (!open) return [];
  const rows = await prisma.listing.findMany({
    where: { sellerId, active: true, credentials: { some: { status: 'AVAILABLE' } } },
    orderBy: { createdAt: 'desc' },
    take: 150,
    select: {
      id: true, title: true, platform: true, price: true, imageAt: true, description: true, createdAt: true,
      _count: { select: { credentials: { where: { status: 'AVAILABLE' } }, orders: { where: { status: { not: 'REFUNDED' } } } } },
    },
  });
  const listings = rows.filter((l) => !isProhibitedListing(l));
  const ratings = await ratingsByListing(listings.map((l) => l.id));
  return listings.map((l) => ({
    id: l.id,
    title: l.title,
    platform: l.platform,
    price: l.price,
    imageAt: l.imageAt ? l.imageAt.getTime() : null,
    description: l.description,
    stock: l._count.credentials,
    sold: l._count.orders,
    rating: ratings[l.id]?.avg ?? 0,
    reviews: ratings[l.id]?.count ?? 0,
    createdAt: l.createdAt.getTime(),
  }));
}

/** Shop-wide numbers and visible reviews. */
export async function shopSummary(sellerId: string) {
  const [sold, customers, raw] = await Promise.all([
    prisma.order.count({ where: { listing: { sellerId }, status: { not: 'REFUNDED' } } }),
    prisma.order.groupBy({ by: ['userId'], where: { listing: { sellerId }, status: { not: 'REFUNDED' } } }).then((r) => r.length),
    prisma.review.findMany({
      where: { listing: { sellerId }, hidden: false },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: { id: true, rating: true, comment: true, authorName: true, user: { select: { name: true } }, listing: { select: { title: true, description: true, platform: true } } },
    }),
  ]);
  const reviews = raw.filter((r) => !r.listing || !isProhibitedListing(r.listing));
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  return { sold, customers, reviews, avg };
}
