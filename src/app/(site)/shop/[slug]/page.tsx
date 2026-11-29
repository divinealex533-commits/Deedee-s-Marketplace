import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, BadgeCheck, PackageOpen, ShieldCheck, Store, Zap } from 'lucide-react';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { naira } from '@/lib/format';
import { SITE_URL } from '@/lib/site';
import ListingImage from '@/components/ListingImage';
import { PlatformBadge } from '@/components/PlatformIcon';
import CopyButton from '@/components/CopyButton';

export const dynamic = 'force-dynamic';

async function getShop(slug: string) {
  return prisma.user.findFirst({
    where: { shopSlug: slug.toLowerCase(), accountType: 'SELLER', banned: false },
    select: { id: true, name: true, shopName: true, shopBio: true, shopSlug: true, referralCode: true, sellerUntil: true, createdAt: true },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) return { title: 'Shop not found' };
  const name = shop.shopName || shop.name;
  return {
    title: { absolute: `${name} · DeeDee’s Marketplace` },
    description: shop.shopBio || `Shop ${name} on DeeDee’s Marketplace. Pay from your wallet and get your login instantly.`,
  };
}

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  const name = shop.shopName || shop.name;
  const open = Boolean(shop.sellerUntil && shop.sellerUntil > new Date());
  const [listings, sold, session] = await Promise.all([
    open
      ? prisma.listing.findMany({
          where: { sellerId: shop.id, active: true, credentials: { some: { status: 'AVAILABLE' } } },
          orderBy: { createdAt: 'desc' },
          take: 60,
          select: { id: true, title: true, platform: true, price: true, imageAt: true, description: true, _count: { select: { credentials: { where: { status: 'AVAILABLE' } } } } },
        })
      : [],
    prisma.order.count({ where: { listing: { sellerId: shop.id }, status: { not: 'REFUNDED' } } }),
    getSession(),
  ]);
  const link = `${SITE_URL}/shop/${shop.shopSlug}`;
  const signup = `/signup?ref=${shop.referralCode}`;
  const buyHref = (id: string) => (session ? `/dashboard/marketplace/${id}` : `/login?next=${encodeURIComponent(`/dashboard/marketplace/${id}`)}`);

  return (
    <>
      {/* Shop header */}
      <section className="theme-fixed relative overflow-hidden bg-gradient-to-br from-[#1E1466] via-[#3A22B8] to-accent text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="container-x relative py-10 sm:py-14">
          <div className="flex flex-wrap items-center gap-5">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-white font-display text-4xl font-bold text-[#3A22B8] shadow-2xl shadow-black/30">{name.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-[clamp(30px,5vw,48px)] font-bold leading-tight">{name}</h1>
              <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
                <Store className="h-4 w-4" aria-hidden="true" /> Seller on DeeDee’s Marketplace
              </p>
            </div>
          </div>
          {shop.shopBio && <p className="mt-5 max-w-2xl text-lg text-white/85">{shop.shopBio}</p>}
          <ul className="mt-6 flex flex-wrap gap-2 text-sm">
            <li className="rounded-full bg-white/15 px-3 py-1.5 font-semibold">{listings.length} product{listings.length === 1 ? '' : 's'}</li>
            {sold > 0 && <li className="rounded-full bg-white/15 px-3 py-1.5 font-semibold">{sold.toLocaleString()} sold</li>}
            <li className="rounded-full bg-white/15 px-3 py-1.5 font-semibold">Joined {shop.createdAt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</li>
          </ul>
          {!session && (
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href={signup} className="btn bg-white px-6 py-3.5 font-semibold text-[#2E1FA0] hover:bg-white/90">Create free account to buy <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <Link href="/login" className="btn border border-white/40 bg-white/10 px-6 py-3.5 font-semibold text-white hover:bg-white/20">I have an account</Link>
            </div>
          )}
        </div>
      </section>

      {/* Trust */}
      <section aria-label="Buying here is safe" className="container-x pt-6">
        <ul className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: ShieldCheck, text: 'Refund to your wallet if it isn’t as described' },
            { icon: Zap, text: 'Login delivered to your dashboard instantly' },
            { icon: BadgeCheck, text: 'Payments held and protected by DeeDee’s' },
          ].map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-4 text-sm font-medium text-soft">
              <Icon className="h-5 w-5 shrink-0 text-accent-text" aria-hidden="true" /> {text}
            </li>
          ))}
        </ul>
      </section>

      {/* Products */}
      <section className="container-x pb-16 pt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-white">Products</h2>
          <div className="flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-1.5">
            <span className="max-w-[220px] truncate text-sm text-muted">{link.replace(/^https?:\/\//, '')}</span>
            <CopyButton value={link} label="Shop link" />
          </div>
        </div>
        {listings.length ? (
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {listings.map((l) => (
              <li key={l.id} className="card flex flex-col overflow-hidden">
                <ListingImage id={l.id} imageAt={l.imageAt} platform={l.platform} title={l.title} className="aspect-[16/9]" />
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <PlatformBadge platform={l.platform} />
                  <h3 className="line-clamp-2 font-semibold leading-snug text-white">{l.title}</h3>
                  {l.description && <p className="line-clamp-2 text-sm text-muted">{l.description}</p>}
                  <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                    <span>
                      <span className="block font-display text-2xl font-bold text-white">{naira(l.price)}</span>
                      <span className="text-[13px] text-success">{l._count.credentials} in stock</span>
                    </span>
                    <Link href={buyHref(l.id)} className="btn btn-primary">Buy now</Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="card mt-6 flex flex-col items-center p-10 text-center">
            <PackageOpen className="h-10 w-10 text-accent-text" aria-hidden="true" />
            <p className="mt-3 font-semibold text-white">{open ? 'New stock coming soon' : 'This shop is taking a short break'}</p>
            <p className="mt-1 text-muted">Meanwhile, you can shop everything else on DeeDee’s Marketplace.</p>
            <Link href={session ? '/dashboard/marketplace' : '/signup'} className="btn btn-primary mt-5">Browse the marketplace</Link>
          </div>
        )}
      </section>
    </>
  );
}
