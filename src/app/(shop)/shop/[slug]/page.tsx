import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, BadgeCheck, CalendarDays, CreditCard, LayoutDashboard, LogIn, Package, ShieldCheck, ShoppingBag, Star, Zap } from 'lucide-react';
import { SiWhatsapp } from 'react-icons/si';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { SITE_URL } from '@/lib/site';
import { shopTheme } from '@/lib/shopTheme';
import { ratingsByListing, reviewAuthor } from '@/lib/reviews';
import CopyButton from '@/components/CopyButton';
import ThemeToggle from '@/components/ThemeToggle';
import ShopProducts, { type ShopItem } from './ShopProducts';

export const dynamic = 'force-dynamic';

async function getShop(slug: string) {
  return prisma.user.findFirst({
    where: { shopSlug: slug.toLowerCase(), accountType: 'SELLER', banned: false },
    select: { id: true, name: true, shopName: true, shopBio: true, shopSlug: true, shopColor: true, shopShowPhoto: true, avatarAt: true, referralCode: true, sellerUntil: true, createdAt: true },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) return { title: 'Shop not found' };
  const name = shop.shopName || shop.name;
  const description = shop.shopBio || `Shop ${name}. Pay safely and get your login instantly.`;
  return {
    title: { absolute: name },
    description,
    openGraph: { title: name, description, type: 'website', url: `${SITE_URL}/shop/${shop.shopSlug}` },
  };
}

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  const name = shop.shopName || shop.name;
  const theme = shopTheme(shop.shopColor);
  const open = Boolean(shop.sellerUntil && shop.sellerUntil > new Date());

  const [listings, sold, customers, reviews, session] = await Promise.all([
    open
      ? prisma.listing.findMany({
          where: { sellerId: shop.id, active: true, credentials: { some: { status: 'AVAILABLE' } } },
          orderBy: { createdAt: 'desc' },
          take: 120,
          select: {
            id: true, title: true, platform: true, price: true, imageAt: true, description: true, createdAt: true,
            _count: { select: { credentials: { where: { status: 'AVAILABLE' } }, orders: { where: { status: { not: 'REFUNDED' } } } } },
          },
        })
      : [],
    prisma.order.count({ where: { listing: { sellerId: shop.id }, status: { not: 'REFUNDED' } } }),
    prisma.order.groupBy({ by: ['userId'], where: { listing: { sellerId: shop.id }, status: { not: 'REFUNDED' } } }).then((r) => r.length),
    prisma.review.findMany({
      where: { listing: { sellerId: shop.id }, hidden: false },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, rating: true, comment: true, createdAt: true, authorName: true, user: { select: { name: true } }, listing: { select: { title: true } } },
    }),
    getSession(),
  ]);

  const ratings = await ratingsByListing(listings.map((l) => l.id));
  const items: ShopItem[] = listings.map((l) => ({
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
  const inStock = items.reduce((a, i) => a + i.stock, 0);
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  const quotes = reviews.filter((r) => r.comment.trim().length > 3).slice(0, 6);

  const link = `${SITE_URL}/shop/${shop.shopSlug}`;
  const share = `https://wa.me/?text=${encodeURIComponent(`Check out ${name}: ${link}`)}`;
  const signup = `/signup?ref=${shop.referralCode}`;
  const initial = name.slice(0, 1).toUpperCase();
  const logo = (size: string, text: string) =>
    shop.avatarAt && shop.shopShowPhoto ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/api/avatars/${shop.id}?v=${shop.avatarAt.getTime()}`} alt="" className={`${size} shrink-0 rounded-2xl object-cover`} />
    ) : (
      <span className={`theme-fixed ${size} flex shrink-0 items-center justify-center rounded-2xl font-display font-bold text-white ${text}`} style={{ background: `linear-gradient(135deg, ${theme.via}, ${theme.to})` }}>
        {initial}
      </span>
    );

  const stats = [
    { icon: Package, value: items.length.toLocaleString(), label: items.length === 1 ? 'product' : 'products' },
    { icon: ShoppingBag, value: sold.toLocaleString(), label: 'sold' },
    ...(reviews.length ? [{ icon: Star, value: avg.toFixed(1), label: `rating (${reviews.length})` }] : []),
    { icon: CalendarDays, value: shop.createdAt.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }), label: 'joined' },
  ];

  return (
    <div className="min-h-screen bg-ink">
      {/* ── Shop header ── */}
      <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
        <div className="container-x flex h-16 items-center gap-3">
          <a href="#top" className="flex min-w-0 flex-1 items-center gap-3">
            {logo('h-10 w-10', 'text-lg')}
            <span className="min-w-0">
              <span className="flex items-center gap-1 truncate font-display text-lg font-bold text-white">
                <span className="truncate">{name}</span>
                {open && <BadgeCheck className="h-5 w-5 shrink-0" style={{ color: theme.to }} aria-label="Verified seller" />}
              </span>
            </span>
          </a>
          <ThemeToggle />
          {session ? (
            <Link href="/dashboard/orders" className="btn theme-fixed text-white hover:brightness-110" style={{ background: theme.to }}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">My orders</span>
            </Link>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(`/shop/${shop.shopSlug}`)}`} className="btn btn-ghost">
              <LogIn className="h-4 w-4" aria-hidden="true" /> Log in
            </Link>
          )}
        </div>
      </header>

      <main id="top">
        {/* ── Hero ── */}
        <section className="theme-fixed relative overflow-hidden text-white" style={{ background: `linear-gradient(135deg, ${theme.from} 0%, ${theme.via} 55%, ${theme.to} 100%)` }}>
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-black/20 blur-3xl" />
          <div className="container-x relative py-10 sm:py-16">
            <div className="flex flex-wrap items-center gap-5">
              <div className="rounded-[28px] bg-white/15 p-1.5 shadow-2xl shadow-black/30">{logo('h-20 w-20 sm:h-24 sm:w-24', 'text-4xl')}</div>
              <div className="min-w-0 flex-1">
                <h1 className="break-words font-display text-[clamp(32px,6vw,56px)] font-bold leading-[1.05]">{name}</h1>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {open ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1"><BadgeCheck className="h-4 w-4" aria-hidden="true" /> Verified seller</span>
                  ) : (
                    <span className="rounded-full bg-black/25 px-3 py-1">On a short break</span>
                  )}
                  {customers > 0 && <span className="rounded-full bg-white/15 px-3 py-1">{customers.toLocaleString()} happy customer{customers === 1 ? '' : 's'}</span>}
                </p>
              </div>
            </div>
            {shop.shopBio && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/90">{shop.shopBio}</p>}

            <dl className="mt-8 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map(({ icon: Icon, value, label }) => (
                <div key={label} className="rounded-2xl p-4 ring-1 ring-white/15 backdrop-blur" style={{ background: 'rgba(255,255,255,0.1)' }}>
                  <Icon className="h-5 w-5 text-white/80" aria-hidden="true" />
                  <dd className="mt-2 font-display text-2xl font-bold">{value}</dd>
                  <dt className="text-[13px] text-white/75">{label}</dt>
                </div>
              ))}
            </dl>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {items.length > 0 && (
                <a href="#products" className="btn bg-white px-6 py-3.5 font-semibold hover:bg-white/90" style={{ color: theme.ink }}>
                  Shop now <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              {!session && (
                <Link href={signup} className="btn border border-white/40 bg-white/10 px-6 py-3.5 font-semibold text-white hover:bg-white/20">
                  Create free account
                </Link>
              )}
              <a href={share} target="_blank" rel="noopener noreferrer" className="btn border border-white/40 bg-white/10 px-6 py-3.5 font-semibold text-white hover:bg-white/20">
                <SiWhatsapp className="h-4 w-4" aria-hidden="true" /> Share shop
              </a>
            </div>
          </div>
        </section>

        {/* ── Why buy here ── */}
        <section aria-label="Why buy here" className="container-x pt-6">
          <ul className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: CreditCard, title: 'Pay your way', text: 'Card, bank transfer, USSD or wallet' },
              { icon: Zap, title: 'Instant delivery', text: 'Your login shows the moment you pay' },
              { icon: ShieldCheck, title: 'Buyer protection', text: 'Refund if it isn’t as described' },
            ].map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-4">
                <span className="theme-fixed flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: theme.to }}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-semibold text-white">{title}</span>
                  <span className="block text-sm text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Products ── */}
        <section id="products" aria-labelledby="products-h" className="container-x scroll-mt-20 pb-6 pt-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="products-h" className="font-display text-2xl font-bold text-white sm:text-3xl">Products</h2>
              {inStock > 0 && <p className="mt-1 text-sm text-muted">{inStock.toLocaleString()} item{inStock === 1 ? '' : 's'} ready for instant delivery</p>}
            </div>
          </div>
          {items.length ? (
            <ShopProducts items={items} buyBase="/dashboard/marketplace/" loggedIn={Boolean(session)} accent={theme.to} />
          ) : (
            <div className="card flex flex-col items-center p-10 text-center">
              <Package className="h-10 w-10 text-muted" aria-hidden="true" />
              <p className="mt-3 font-semibold text-white">{open ? 'New stock is on the way' : `${name} is taking a short break`}</p>
              <p className="mt-1 text-muted">Check back soon, or share this shop with a friend.</p>
            </div>
          )}
        </section>

        {/* ── Reviews ── */}
        {quotes.length > 0 && (
          <section aria-labelledby="reviews-h" className="container-x py-10">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="reviews-h" className="font-display text-2xl font-bold text-white">What customers say</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-panel px-3 py-1 text-sm font-semibold text-soft">
                <Star className="h-4 w-4 fill-[#F5B301] text-[#F5B301]" aria-hidden="true" /> {avg.toFixed(1)} from {reviews.length} review{reviews.length === 1 ? '' : 's'}
              </span>
            </div>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {quotes.map((r) => (
                <li key={r.id} className="card flex flex-col gap-3 p-5">
                  <span className="flex gap-0.5" aria-label={`${r.rating} out of 5`}>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} className={`h-4 w-4 ${i < r.rating ? 'fill-[#F5B301] text-[#F5B301]' : 'text-line2'}`} aria-hidden="true" />
                    ))}
                  </span>
                  <p className="flex-1 text-soft">“{r.comment}”</p>
                  <p className="text-sm text-muted">
                    <span className="font-semibold text-white">{reviewAuthor(r)}</span>
                    {r.listing?.title ? ` · ${r.listing.title}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ── Share ── */}
        <section className="container-x pb-14 pt-4">
          <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            {logo('h-12 w-12', 'text-xl')}
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">Share {name}</p>
              <p className="truncate text-sm text-muted">{link.replace(/^https?:\/\//, '')}</p>
            </div>
            <div className="flex gap-2">
              <CopyButton value={link} label="Shop link" />
              <a href={share} target="_blank" rel="noopener noreferrer" className="btn bg-whatsapp text-white hover:brightness-110">
                <SiWhatsapp className="h-4 w-4" aria-hidden="true" /> WhatsApp
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-line">
        <div className="container-x flex flex-col items-center gap-1 py-6 pb-28 text-center text-[13px] text-muted sm:pb-8">
          <p className="font-semibold text-soft">© {new Date().getFullYear()} {name}</p>
          <p>
            Secure payments &amp; delivery by{' '}
            <Link href="/" className="underline-offset-2 hover:underline">DeeDee’s</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
