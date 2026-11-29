import Link from 'next/link';
import { redirect } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import type { Prisma } from '@prisma/client';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { naira } from '@/lib/format';
import { displayBalance } from '@/lib/displayBalance';
import { itemPreview } from '@/lib/image';
import ProductCard from '@/components/ProductCard';
import CategoryTile from '@/components/CategoryTile';
import { ratingsByListing } from '@/lib/reviews';

export const metadata = { title: 'Marketplace' };

const PER_PAGE = 24;

/** Category chips with stock counts. Cached for a minute so thousands of listings don't slow every visit. */
const getCategoryChips = unstable_cache(
  async () => {
    const rows = await prisma.listing.findMany({
      where: { active: true, OR: [{ credentials: { some: { status: 'AVAILABLE' } } }, { supplierStock: { gt: 0 } }] },
      select: { platform: true, supplierStock: true, category: { select: { name: true, emoji: true, order: true } }, _count: { select: { credentials: { where: { status: 'AVAILABLE' } } } } },
    });
    const m = new Map<string, { name: string; emoji: string; order: number; listings: number }>();
    for (const l of rows) {
      const name = l.category?.name ?? l.platform;
      const c = m.get(name) ?? { name, emoji: l.category?.emoji ?? '', order: l.category?.order ?? 1000, listings: 0 };
      c.listings++;
      m.set(name, c);
    }
    return [...m.values()].sort((a, b) => a.order - b.order || b.listings - a.listings);
  },
  ['marketplace-chips'],
  { revalidate: 60 },
);

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<{ platform?: string; category?: string; q?: string; page?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const group = (sp.category ?? sp.platform ?? '').trim();
  const q = (sp.q ?? '').trim().slice(0, 80);
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);

  // Only listings with stock; filter by category (or platform when uncategorised) and search words
  const where: Prisma.ListingWhereInput = {
    active: true,
    AND: [
      { OR: [{ credentials: { some: { status: 'AVAILABLE' } } }, { supplierStock: { gt: 0 } }] },
      ...(group ? [{ OR: [{ category: { name: group } }, { categoryId: null, platform: group }] }] : []),
      ...q.split(/\s+/).filter(Boolean).slice(0, 5).map((w) => ({
        OR: [{ title: { contains: w, mode: 'insensitive' as const } }, { platform: { contains: w, mode: 'insensitive' as const } }, { description: { contains: w, mode: 'insensitive' as const } }],
      })),
    ],
  };

  const include = {
    category: { select: { name: true, emoji: true } },
    seller: { select: { name: true, shopName: true } },
    _count: { select: { credentials: { where: { status: 'AVAILABLE' as const } } } },
    credentials: { where: { status: 'AVAILABLE' as const }, orderBy: { createdAt: 'asc' as const }, take: 3, select: { id: true, previewUrl: true } },
  };
  const ownWhere: Prisma.ListingWhereInput = { AND: [where, { supplier: null }] };
  const supWhere: Prisma.ListingWhereInput = { AND: [where, { supplier: { not: null } }] };
  const [chips, ownTotal, supTotal] = await Promise.all([getCategoryChips(), prisma.listing.count({ where: ownWhere }), prisma.listing.count({ where: supWhere })]);
  const total = ownTotal + supTotal;

  // Mix your own products in with JosixLog's: every 3rd card is yours until yours run out,
  // so customers see both kinds on every page instead of only yours first.
  const start = (page - 1) * PER_PAGE;
  const end = Math.min(start + PER_PAGE, total);
  // How many of yours come before position k (when JosixLog runs out, yours fill the rest)
  const ownBefore = (k: number) => Math.min(ownTotal, Math.max(Math.min(ownTotal, Math.ceil(k / 3)), k - supTotal));
  const o0 = ownBefore(start);
  const o1 = ownBefore(Math.max(start, end));
  const s0 = start - o0;
  const s1 = Math.max(start, end) - o1;
  const [ownRows, supRows] = await Promise.all([
    o1 > o0 ? prisma.listing.findMany({ where: ownWhere, include, orderBy: { createdAt: 'desc' }, skip: o0, take: o1 - o0 }) : [],
    s1 > s0 ? prisma.listing.findMany({ where: supWhere, include, orderBy: { createdAt: 'desc' }, skip: s0, take: s1 - s0 }) : [],
  ]);
  const listings: (typeof supRows)[number][] = [];
  let oi = 0;
  let si = 0;
  for (let k = start; k < end; k++) {
    const next = ownBefore(k + 1) > ownBefore(k) ? ownRows[oi++] : supRows[si++];
    if (next) listings.push(next);
  }
  const ratings = await ratingsByListing(listings.map((l) => l.id));
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  const href = (over: { category?: string | null; q?: string | null; page?: number }) => {
    const p = new URLSearchParams();
    const c = over.category === undefined ? group : over.category;
    const s = over.q === undefined ? q : over.q;
    if (c) p.set('category', c);
    if (s) p.set('q', s);
    if (over.page && over.page > 1) p.set('page', String(over.page));
    const str = p.toString();
    return `/dashboard/marketplace${str ? `?${str}` : ''}`;
  };
  if (page > pages) redirect(href({ page: pages }));
  const chip = (on: boolean) =>
    `flex shrink-0 flex-col items-center gap-1.5 rounded-2xl border px-3 py-2.5 text-[13px] font-medium transition min-w-[80px] ${
      on ? 'border-accent bg-accent/15 text-white ring-1 ring-accent' : 'border-line2 bg-panel text-soft hover:text-white'
    }`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Marketplace</h1>
          <p className="mt-1 text-muted">Search or pick a category, then tap Buy now.</p>
        </div>
        <div className="rounded-xl border border-line bg-panel px-4 py-2.5 text-sm">
          <span className="text-muted">Wallet: </span>
          <span className="font-semibold text-white">{naira(displayBalance(user))}</span>
          <Link href="/dashboard/wallet" className="ml-3 font-semibold text-accent-text">Top up</Link>
        </div>
      </div>

      {/* Search */}
      <form role="search" action="/dashboard/marketplace" className="relative">
        {group && <input type="hidden" name="category" value={group} />}
        <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-placeholder" />
        <label htmlFor="stock-search" className="sr-only">Search accounts</label>
        <input id="stock-search" type="search" name="q" defaultValue={q} placeholder="Search accounts… then press Enter" autoComplete="off" className="input h-14 rounded-2xl pl-12 pr-28 text-[16px]" />
        <button type="submit" className="btn btn-primary absolute right-2 top-1/2 -translate-y-1/2 px-4 py-2">Search</button>
      </form>

      {/* Categories */}
      {chips.length > 1 && (
        <nav aria-label="Categories" className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
          <Link href={href({ category: null, page: 1 })} aria-current={!group ? 'page' : undefined} className={chip(!group)}>
            <span aria-hidden="true" className="emoji flex h-9 w-9 items-center justify-center rounded-xl bg-line text-xl leading-none">🛍️</span>
            All
          </Link>
          {chips.map((c) => (
            <Link key={c.name} href={href({ category: c.name, page: 1 })} aria-current={group === c.name ? 'page' : undefined} className={chip(group === c.name)}>
              <span className="relative">
                <CategoryTile name={c.name} emoji={c.emoji} size={36} />
                <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{c.listings}</span>
              </span>
              <span className="max-w-[88px] truncate">{c.name}</span>
            </Link>
          ))}
        </nav>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted" aria-live="polite">
        <span>
          {total.toLocaleString()} listing{total === 1 ? '' : 's'}{group ? ` in ${group}` : ''}{q ? ` for “${q}”` : ''}
          {pages > 1 ? ` · page ${page} of ${pages}` : ''}
        </span>
        {(group || q) && (
          <Link href="/dashboard/marketplace" className="inline-flex items-center gap-1 font-medium text-accent-text"><X className="h-4 w-4" aria-hidden="true" /> Clear filters</Link>
        )}
      </div>

      {listings.length ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {listings.map((l) => (
            <ProductCard
              key={l.id}
              href={`/dashboard/marketplace/${l.id}`}
              p={{
                id: l.id,
                title: l.title,
                platform: l.platform,
                category: l.category?.name,
                categoryEmoji: l.category?.emoji,
                seller: l.seller ? l.seller.shopName || l.seller.name : null,
                description: l.description,
                price: l.price,
                stock: l.supplier ? l.supplierStock : l._count.credentials,
                walletOnly: Boolean(l.supplier),
                imageAt: l.imageAt,
                rating: ratings[l.id],
                showLogin: l.showLogin,
                items: l.credentials.map((c, i) => ({ id: c.id, ...itemPreview(c.previewUrl, i + 1) })),
              }}
            />
          ))}
        </div>
      ) : (
        <div className="card p-10 text-center">
          <p className="font-semibold text-white">No results</p>
          <p className="mt-1 text-muted">No listings match that right now. Try another word or category, or message support.</p>
          <Link href="/dashboard/marketplace" className="btn btn-ghost btn-sm mt-4">Show everything</Link>
        </div>
      )}

      {pages > 1 && (
        // Big, full-width buttons with space below so the floating Help button never covers them
        <nav aria-label="Pages" className="mx-auto w-full max-w-xl space-y-3 pb-24 pt-2">
          {page < pages && (
            <Link href={href({ page: page + 1 })} scroll className="btn btn-primary w-full py-4 text-base">
              Next page ({page + 1} of {pages}) <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          )}
          <div className="grid grid-cols-[1fr_auto] items-center gap-3">
            {page > 1 ? (
              <Link href={href({ page: page - 1 })} className="btn btn-ghost w-full py-3"><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous page</Link>
            ) : (
              <Link href={href({ page: pages })} className="btn btn-ghost w-full py-3">Last page <ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
            )}
            <form action="/dashboard/marketplace" className="flex items-center gap-2">
              {group && <input type="hidden" name="category" value={group} />}
              {q && <input type="hidden" name="q" value={q} />}
              <label htmlFor="go-page" className="sr-only">Go to page</label>
              <input id="go-page" name="page" type="number" inputMode="numeric" min={1} max={pages} placeholder={String(page)} className="input w-20 py-3 text-center" />
              <button type="submit" className="btn btn-ghost py-3">Go</button>
            </form>
          </div>
          {page > 1 && (
            <Link href={href({ page: 1 })} className="block text-center text-sm font-medium text-accent-text">Back to page 1</Link>
          )}
        </nav>
      )}
    </>
  );
}
