import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight, BadgeCheck, CalendarDays, ChevronDown, CreditCard, LayoutDashboard, Lock, LogIn, Package, ShieldCheck, ShoppingBag, Sparkles, Star, UserPlus, Zap,
} from 'lucide-react';
import { SiWhatsapp } from 'react-icons/si';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { SITE_URL } from '@/lib/site';
import { shopTheme } from '@/lib/shopTheme';
import { isProhibitedListing } from '@/lib/listingPolicy';
import { ratingsByListing, reviewAuthor } from '@/lib/reviews';
import CopyButton from '@/components/CopyButton';
import ThemeToggle from '@/components/ThemeToggle';
import { PlatformTile } from '@/components/PlatformIcon';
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

  const [rawListings, sold, customers, rawReviews, session] = await Promise.all([
    open
      ? prisma.listing.findMany({
          where: { sellerId: shop.id, active: true, credentials: { some: { status: 'AVAILABLE' } } },
          orderBy: { createdAt: 'desc' },
          take: 150,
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
      take: 40,
      select: { id: true, rating: true, comment: true, createdAt: true, authorName: true, user: { select: { name: true } }, listing: { select: { title: true, description: true } } },
    }),
    getSession(),
  ]);

  // Fraud and abuse tools are never shown on shop pages
  const listings = rawListings.filter((l) => !isProhibitedListing(l));
  const reviews = rawReviews.filter((r) => !r.listing || !isProhibitedListing(r.listing));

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
  const categories = [...items.reduce((m, i) => m.set(i.platform, (m.get(i.platform) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

  const here = `/shop/${shop.shopSlug}`;
  const link = `${SITE_URL}${here}`;
  const share = `https://wa.me/?text=${encodeURIComponent(`Check out ${name}: ${link}`)}`;
  const signup = `/signup?ref=${shop.referralCode}&next=${encodeURIComponent(`${here}#products`)}`;
  const login = `/login?next=${encodeURIComponent(`${here}#products`)}`;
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

  const lightBtn = 'btn bg-white px-6 py-3.5 font-semibold hover:bg-white/90';
  const glassBtn = 'btn border border-white/40 bg-white/10 px-6 py-3.5 font-semibold text-white hover:bg-white/20';
  const sectionTitle = 'font-display text-2xl font-bold text-white sm:text-3xl';

  const why = (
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
  );

  const reviewList = quotes.length > 0 && (
    <section aria-labelledby="reviews-h" className="container-x py-10">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="reviews-h" className={sectionTitle}>What customers say</h2>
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
              {session && r.listing?.title ? ` · ${r.listing.title}` : ' · verified buyer'}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="min-h-screen bg-ink">
      {/* ── Shop header ── */}
      <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
        <div className="container-x flex h-16 items-center gap-3">
          <a href="#top" className="flex min-w-0 flex-1 items-center gap-3">
            {logo('h-10 w-10', 'text-lg')}
            <span className="flex min-w-0 items-center gap-1 font-display text-lg font-bold text-white">
              <span className="truncate">{name}</span>
              {open && <BadgeCheck className="h-5 w-5 shrink-0" style={{ color: theme.to }} aria-label="Verified seller" />}
            </span>
          </a>
          <ThemeToggle />
          {session ? (
            <Link href="/dashboard/orders" className="btn theme-fixed text-white hover:brightness-110" style={{ background: theme.to }}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">My orders</span>
            </Link>
          ) : (
            <Link href={login} className="btn btn-ghost">
              <LogIn className="h-4 w-4" aria-hidden="true" /> Log in
            </Link>
          )}
        </div>
      </header>

      <main id="top">
        {/* ── Hero ── */}
        <section className="theme-fixed relative overflow-hidden text-white" style={{ background: `linear-gradient(135deg, ${theme.from} 0%, ${theme.via} 55%, ${theme.to} 100%)` }}>
          <div aria-hidden="true" className="dd-bob pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-black/20 blur-3xl" />
          <div className="container-x relative py-12 sm:py-20">
            <div className="flex flex-wrap items-center gap-5">
              <div className="rounded-[28px] bg-white/15 p-1.5 shadow-2xl shadow-black/30">{logo('h-20 w-20 sm:h-24 sm:w-24', 'text-4xl')}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Welcome to</p>
                <h1 className="break-words font-display text-[clamp(34px,7vw,64px)] font-bold leading-[1.02]">{name}</h1>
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
            {shop.shopBio && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/90 sm:text-xl">{shop.shopBio}</p>}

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
              {session ? (
                items.length > 0 && (
                  <a href="#products" className={lightBtn} style={{ color: theme.ink }}>
                    Shop now <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )
              ) : (
                <>
                  <Link href={signup} className={lightBtn} style={{ color: theme.ink }}>
                    <UserPlus className="h-4 w-4" aria-hidden="true" /> Create free account to shop
                  </Link>
                  <Link href={login} className={glassBtn}>
                    I have an account <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </>
              )}
              <a href={share} target="_blank" rel="noopener noreferrer" className={glassBtn}>
                <SiWhatsapp className="h-4 w-4" aria-hidden="true" /> Share shop
              </a>
            </div>
          </div>
        </section>

        {session ? (
          <>
            <section aria-label="Why buy here" className="container-x pt-6">{why}</section>

            {/* ── Products (customers who are logged in) ── */}
            <section id="products" aria-labelledby="products-h" className="container-x scroll-mt-20 pb-6 pt-10">
              <div className="mb-5">
                <h2 id="products-h" className={sectionTitle}>Products</h2>
                {inStock > 0 && <p className="mt-1 text-sm text-muted">{inStock.toLocaleString()} item{inStock === 1 ? '' : 's'} ready for instant delivery</p>}
              </div>
              {items.length ? (
                <ShopProducts items={items} buyBase="/dashboard/marketplace/" loggedIn accent={theme.to} />
              ) : (
                <div className="card flex flex-col items-center p-10 text-center">
                  <Package className="h-10 w-10 text-muted" aria-hidden="true" />
                  <p className="mt-3 font-semibold text-white">{open ? 'New stock is on the way' : `${name} is taking a short break`}</p>
                  <p className="mt-1 text-muted">Check back soon.</p>
                </div>
              )}
            </section>

            {reviewList}
          </>
        ) : (
          <>
            {/* ── Members-only shop ── */}
            <section id="products" aria-labelledby="locked-h" className="container-x scroll-mt-20 pt-10">
              <div className="card relative overflow-hidden">
                <ul aria-hidden="true" className="grid select-none gap-4 p-5 opacity-60 blur-[6px] sm:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <li key={i} className={`rounded-2xl border border-line bg-panel2 p-4 ${i > 0 ? 'hidden sm:block' : ''}`}>
                      <div className="aspect-[16/9] rounded-xl" style={{ background: `linear-gradient(135deg, ${theme.via}, ${theme.to})` }} />
                      <div className="mt-3 h-4 w-3/4 rounded bg-line2" />
                      <div className="mt-2 h-3 w-1/2 rounded bg-line" />
                      <div className="mt-4 flex items-center justify-between">
                        <div className="h-6 w-20 rounded bg-line2" />
                        <div className="h-9 w-24 rounded-xl" style={{ background: theme.to }} />
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink/55 p-6 text-center">
                  <span className="theme-fixed flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-xl" style={{ background: theme.to }}>
                    <Lock className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h2 id="locked-h" className="mt-4 font-display text-xl font-bold text-white sm:text-2xl">
                    {items.length > 0 ? `${items.length} product${items.length === 1 ? '' : 's'} waiting for you` : 'Members-only shop'}
                  </h2>
                  <p className="mt-1 max-w-md text-soft">Log in or create a free account to see products, prices and stock.</p>
                  <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                    <Link href={signup} className="btn theme-fixed text-white hover:brightness-110" style={{ background: theme.to }}>Create free account</Link>
                    <Link href={login} className="btn btn-ghost">Log in</Link>
                  </div>
                </div>
              </div>
            </section>

            {/* ── Categories ── */}
            {categories.length > 0 && (
              <section aria-labelledby="cats-h" className="container-x pt-12">
                <h2 id="cats-h" className={sectionTitle}>What you’ll find here</h2>
                <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {categories.map(([p, n]) => (
                    <li key={p}>
                      <Link href={signup} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:-translate-y-0.5 hover:border-line2">
                        <PlatformTile platform={p} size={44} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-white">{p}</span>
                          <span className="block text-[13px] text-muted">{n} product{n === 1 ? '' : 's'}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* ── How it works ── */}
            <section aria-labelledby="how-h" className="container-x pt-12">
              <h2 id="how-h" className={sectionTitle}>How to buy</h2>
              <ol className="mt-5 grid gap-4 sm:grid-cols-3">
                {[
                  { icon: UserPlus, title: 'Create your free account', text: 'It takes less than a minute. Already have one? Just log in.' },
                  { icon: ShoppingBag, title: `Browse ${name}`, text: 'See every product, price and how many are in stock.' },
                  { icon: Sparkles, title: 'Pay and get it instantly', text: 'Pay by card, transfer or wallet. Your login shows right away.' },
                ].map(({ icon: Icon, title, text }, i) => (
                  <li key={title} className="card relative p-5">
                    <span className="absolute right-5 top-4 font-display text-4xl font-bold text-line2">{i + 1}</span>
                    <span className="theme-fixed flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ background: theme.to }}>
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 font-semibold text-white">{title}</h3>
                    <p className="mt-1 text-sm text-muted">{text}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section aria-label="Why buy here" className="container-x pt-8">{why}</section>

            {reviewList}

            {/* ── FAQ ── */}
            <section aria-labelledby="faq-h" className="container-x pt-6">
              <h2 id="faq-h" className={sectionTitle}>Questions</h2>
              <div className="mt-5 space-y-3">
                {[
                  { q: 'Why do I need an account?', a: 'Your account is where your logins are delivered and kept safe. It’s free and takes less than a minute.' },
                  { q: 'How do I pay?', a: 'Pay by card, bank transfer or USSD at checkout, or top up your wallet and pay from it.' },
                  { q: 'How fast will I get my order?', a: 'Instantly. As soon as your payment is confirmed, the login shows in your dashboard.' },
                  { q: 'What if something is wrong with it?', a: 'Report it from your order. If it isn’t as described, you get your money back to your wallet.' },
                ].map(({ q, a }) => (
                  <details key={q} className="card group p-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-white">
                      {q}
                      <ChevronDown className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <p className="mt-3 text-muted">{a}</p>
                  </details>
                ))}
              </div>
            </section>

            {/* ── Final call to action ── */}
            <section className="container-x py-12">
              <div className="theme-fixed relative overflow-hidden rounded-3xl p-8 text-center text-white sm:p-12" style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.via} 55%, ${theme.to})` }}>
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
                <h2 className="relative font-display text-[clamp(26px,5vw,40px)] font-bold">Ready to shop {name}?</h2>
                <p className="relative mx-auto mt-2 max-w-md text-white/85">Create your free account and see everything in stock.</p>
                <div className="relative mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                  <Link href={signup} className={lightBtn} style={{ color: theme.ink }}>Create free account</Link>
                  <Link href={login} className={glassBtn}>Log in</Link>
                </div>
              </div>
            </section>
          </>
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
