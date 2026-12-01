import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Lock, ShieldCheck, Zap } from 'lucide-react';
import { prisma } from '@/lib/db';
import { getSession, requireUser } from '@/lib/auth';
import { formatDate, naira } from '@/lib/format';
import { itemPreview } from '@/lib/image';
import { expireCheckouts, splitInfo } from '@/lib/checkout';
import { isProhibitedListing } from '@/lib/listingPolicy';
import { reviewAuthor } from '@/lib/reviews';
import { getShop, shopDisplayName, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import ListingImage from '@/components/ListingImage';
import { PlatformBadge } from '@/components/PlatformIcon';
import Stars from '@/components/Stars';
import BuyPanel from '@/app/dashboard/marketplace/[id]/BuyPanel';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  funds: 'You don’t have enough in your wallet for that. Top up your wallet and try again.',
  stock: 'Sorry, one or more of those just sold. Please pick again.',
  gone: 'That product is no longer available.',
  slow: 'You’re going a little fast. Wait a moment and try again.',
  admin: 'You’re logged in as the admin. Admin accounts can’t buy products: use a normal customer account to test buying.',
  too_many: 'You already have 3 unpaid checkouts. Finish or cancel one in My orders first.',
};

const SHOW = 200;

export default async function ShopProductPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ slug, id }, { error }] = await Promise.all([params, searchParams]);
  const shop = await getShop(slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  if (!(await getSession())) redirect(L.login(L.product(id)));
  const user = await requireUser();
  await expireCheckouts().catch(() => 0);

  const listing = await prisma.listing.findFirst({
    where: { id, sellerId: shop.id, active: true },
    include: { _count: { select: { credentials: { where: { status: 'AVAILABLE' } } } } },
  });
  if (!listing || isProhibitedListing(listing)) notFound();

  const theme = shopTheme(shop.shopColor);
  const [items, reviews, summary, split] = await Promise.all([
    prisma.credential.findMany({ where: { listingId: id, status: 'AVAILABLE' }, orderBy: { createdAt: 'asc' }, take: SHOW, select: { id: true, previewUrl: true } }),
    prisma.review.findMany({ where: { listingId: id, hidden: false }, orderBy: { createdAt: 'desc' }, take: 12, include: { user: { select: { name: true } } } }),
    prisma.review.aggregate({ where: { listingId: id, hidden: false }, _avg: { rating: true }, _count: { _all: true } }),
    splitInfo(listing.id),
  ]);
  const stock = listing._count.credentials;
  const avg = summary._avg.rating ?? 0;

  return (
    <div className="container-x space-y-6 py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={L.products} className="btn btn-ghost btn-sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All products
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold" style={{ background: `${theme.to}26`, color: theme.to }}>
          <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Secure checkout
        </span>
      </div>

      {error && ERRORS[error] && <p role="alert" className="alert-error">{ERRORS[error]}</p>}

      <div className="flex flex-wrap gap-6">
        <section className="card min-w-0 flex-[1_1_340px] overflow-hidden">
          <ListingImage id={listing.id} imageAt={listing.imageAt} platform={listing.platform} title={listing.title} className="aspect-[16/10]" />
          <div className="space-y-4 p-6">
            <PlatformBadge platform={listing.platform} className="!text-sm" />
            <h1 className="font-display text-2xl font-bold leading-tight text-white sm:text-3xl">{listing.title}</h1>
            {summary._count._all > 0 && (
              <a href="#reviews" className="flex items-center gap-2 text-sm text-muted hover:text-white">
                <Stars value={avg} /> <strong className="text-white">{avg.toFixed(1)}</strong> · {summary._count._all} review{summary._count._all === 1 ? '' : 's'}
              </a>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-xl px-3 py-1.5 font-display text-2xl font-bold text-white" style={{ background: `${theme.to}26` }}>{naira(listing.price)}</span>
              <span className="text-sm text-muted">each</span>
              <span className={`badge ml-auto ${stock ? 'bg-[#0F3B2C] text-success' : 'bg-[#3A1520] text-danger'}`}>{stock ? `${stock} available` : 'Sold out'}</span>
            </div>
            {listing.description && (
              <div>
                <h2 className="mb-1.5 text-sm font-semibold uppercase tracking-wide text-muted">Details &amp; instructions</h2>
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-soft">{listing.description}</p>
              </div>
            )}
            <ul className="space-y-2 border-t border-line pt-4 text-sm text-soft">
              <li className="flex items-center gap-2"><Zap className="h-4 w-4" style={{ color: theme.to }} aria-hidden="true" /> Delivered instantly to your order</li>
              <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" style={{ color: theme.to }} aria-hidden="true" /> Report a problem for a refund to your wallet</li>
            </ul>
          </div>
        </section>

        <section aria-labelledby="buy" className="card min-w-0 flex-[1_1_380px] p-6">
          <h2 id="buy" className="font-display text-2xl font-bold text-white">Buy from {shopDisplayName(shop)}</h2>
          <p className="mt-1 text-sm text-muted">
            {listing.showLogin ? 'Tick the exact ones you want, or just set a quantity.' : 'Previews are partly hidden until you buy. Tick specific ones, or just set a quantity.'}
          </p>
          {user.role === 'ADMIN' ? (
            <p className="alert-error mt-4">You’re logged in as the admin, so buying is turned off. Use a normal customer account to test buying.</p>
          ) : (
            <BuyPanel
              listingId={listing.id}
              price={listing.price}
              balance={user.balance}
              stock={stock}
              showLogin={listing.showLogin}
              items={items.map((c, i) => ({ id: c.id, ...itemPreview(c.previewUrl, i + 1) }))}
              card={Boolean(split)}
              shop={shop.shopSlug}
            />
          )}
        </section>
      </div>

      <section id="reviews" aria-labelledby="reviews-title" className="card scroll-mt-24 p-6">
        <h2 id="reviews-title" className="text-lg font-semibold text-white">Buyer reviews</h2>
        {reviews.length ? (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-panel2 p-4">
                <div className="flex items-center justify-between gap-3">
                  <Stars value={r.rating} size={14} />
                  <span className="text-[12px] text-muted">{formatDate(r.createdAt)}</span>
                </div>
                {r.comment && <p className="mt-2 text-[15px] text-soft">{r.comment}</p>}
                <p className="mt-2 text-[13px] font-semibold text-white">{reviewAuthor(r)} <span className="font-normal text-success">· verified buyer</span></p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-muted">No reviews yet. You can rate this from your order after you buy.</p>
        )}
      </section>
    </div>
  );
}
