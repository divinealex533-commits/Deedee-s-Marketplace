import { prisma } from './db';
import { reviewerName } from './reviews';
import { startOfLagosDay } from './format';

const DAY = 86_400_000;

/** Everything the Seller hub shows about a seller's sales. Amounts in kobo. */
export async function sellerStats(sellerId: string) {
  const now = Date.now();
  const since = new Date(now - 30 * DAY);
  const [orders, approved, listings, customersAll, reviews] = await Promise.all([
    prisma.order.findMany({
      where: { listing: { sellerId }, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, amount: true, status: true, createdAt: true, listingId: true, userId: true, user: { select: { name: true } }, listing: { select: { title: true, platform: true } } },
    }),
    prisma.sellerEarning.aggregate({ where: { sellerId, status: 'APPROVED' }, _sum: { amount: true } }),
    prisma.listing.findMany({
      where: { sellerId },
      select: { id: true, title: true, platform: true, active: true, price: true, _count: { select: { credentials: { where: { status: 'AVAILABLE' } }, orders: true } } },
    }),
    prisma.order.groupBy({ by: ['userId'], where: { listing: { sellerId }, status: { not: 'REFUNDED' } }, _count: { _all: true } }),
    prisma.review.aggregate({ where: { listing: { sellerId }, hidden: false }, _avg: { rating: true }, _count: { _all: true } }),
  ]);
  const live = orders.filter((o) => o.status !== 'REFUNDED');
  const sum = (from: number) => {
    const rows = live.filter((o) => o.createdAt.getTime() >= from);
    return { count: rows.length, gross: rows.reduce((a, o) => a + o.amount, 0) };
  };
  const todayStart = startOfLagosDay().getTime();

  // Last 14 days, oldest first
  const days = Array.from({ length: 14 }, (_, i) => {
    const from = todayStart - (13 - i) * DAY;
    const rows = live.filter((o) => o.createdAt.getTime() >= from && o.createdAt.getTime() < from + DAY);
    return { label: new Date(from + 12 * 3600_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' }), gross: rows.reduce((a, o) => a + o.amount, 0), count: rows.length };
  });

  // Top products in the last 30 days
  const byListing = new Map<string, { title: string; platform: string; count: number; gross: number }>();
  for (const o of live) {
    const t = byListing.get(o.listingId) ?? { title: o.listing.title, platform: o.listing.platform, count: 0, gross: 0 };
    t.count++;
    t.gross += o.amount;
    byListing.set(o.listingId, t);
  }
  const top = [...byListing.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.gross - a.gross).slice(0, 5);

  const lowStock = listings.filter((l) => l.active && l._count.credentials <= 3).sort((a, b) => a._count.credentials - b._count.credentials);

  return {
    today: sum(todayStart),
    week: sum(now - 7 * DAY),
    month: sum(now - 30 * DAY),
    earnedTotal: approved._sum.amount ?? 0,
    customers: customersAll.length,
    repeatCustomers: customersAll.filter((c) => c._count._all > 1).length,
    productsLive: listings.filter((l) => l.active && l._count.credentials > 0).length,
    stockTotal: listings.reduce((a, l) => a + l._count.credentials, 0),
    rating: { avg: reviews._avg.rating ?? 0, count: reviews._count._all },
    days,
    top,
    lowStock,
    recent: orders.slice(0, 8).map((o) => ({ id: o.id, title: o.listing.title, platform: o.listing.platform, amount: o.amount, status: o.status, at: o.createdAt, customer: reviewerName(o.user.name) })),
  };
}

/** The people who bought from a seller: first name + initial, never contact details. */
export async function sellerCustomers(sellerId: string) {
  const orders = await prisma.order.findMany({
    where: { listing: { sellerId } },
    orderBy: { createdAt: 'asc' },
    take: 5000,
    select: { userId: true, amount: true, status: true, createdAt: true, user: { select: { name: true } }, listing: { select: { title: true } } },
  });
  const map = new Map<string, { id: string; name: string; orders: number; spent: number; refunded: number; first: Date; last: Date; lastItem: string }>();
  for (const o of orders) {
    const c = map.get(o.userId) ?? { id: o.userId, name: reviewerName(o.user.name), orders: 0, spent: 0, refunded: 0, first: o.createdAt, last: o.createdAt, lastItem: o.listing.title };
    if (o.status === 'REFUNDED') c.refunded++;
    else {
      c.orders++;
      c.spent += o.amount;
    }
    c.last = o.createdAt;
    c.lastItem = o.listing.title;
    map.set(o.userId, c);
  }
  return [...map.values()].sort((a, b) => b.spent - a.spent);
}
