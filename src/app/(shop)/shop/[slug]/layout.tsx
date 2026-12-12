import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Headphones, LogOut, Search, ShieldCheck, ShoppingCart, UserRound, Zap } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getShop, shopDisplayName, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import { SITE_URL } from '@/lib/site';
import { shopLogout } from '@/app/actions/auth';
import ThemeToggle from '@/components/ThemeToggle';
import { prisma } from '@/lib/db';
import { tickReminders } from '@/lib/push';
import ShopLogo from './ShopLogo';
import ShopNav from './ShopNav';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) return { title: 'Shop not found' };
  const name = shopDisplayName(shop);
  const description = shop.shopBio || `Shop ${name}. Pay safely and get your login instantly.`;
  return {
    title: { absolute: name, template: `%s · ${name}` },
    description,
    openGraph: { title: name, description, type: 'website', url: `${SITE_URL}/shop/${shop.shopSlug}`, siteName: name },
  };
}

/** A seller's own website: their header, tabs and footer on every shop page. */
export default async function ShopSiteLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop?.shopSlug) notFound();
  const session = await getSession();
  await tickReminders(); // unpaid-order phone reminders (sent after the page loads)
  const name = shopDisplayName(shop);
  const theme = shopTheme(shop.shopColor);
  const L = shopLinks(shop.shopSlug);
  // Unpaid checkouts in this shop (shown on the cart)
  const pending = session
    ? await prisma.checkout.count({ where: { userId: session.uid, status: 'AWAITING_PAYMENT', listing: { sellerId: shop.id } } }).catch(() => 0)
    : 0;

  return (
    <div className="flex min-h-screen flex-col bg-ink">
      {/* ── Top strip ── */}
      <div className="theme-fixed text-white" style={{ background: theme.via }}>
        <div className="container-x flex h-9 items-center justify-between gap-4 text-[12.5px] font-medium">
          <p className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 fill-[#22C55E] text-white" aria-hidden="true" />
            <span className="truncate">Trusted Seller on DeeDee’s Marketplace</span>
          </p>
          <ul className="hidden items-center gap-5 sm:flex">
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Secure Shopping</li>
            <li className="flex items-center gap-1.5"><Zap className="h-4 w-4" aria-hidden="true" /> Fast Delivery</li>
            <li className="flex items-center gap-1.5"><Headphones className="h-4 w-4" aria-hidden="true" /> 24/7 Support</li>
          </ul>
        </div>
      </div>

      {/* ── Header ── */}
      <header className="theme-fixed sticky top-0 z-30 border-b border-[#E7E4F5] bg-white text-[#1B1640] shadow-sm">
        <div className="container-x flex h-[68px] items-center gap-3 lg:gap-6">
          <Link href={L.home} className="flex min-w-0 items-center gap-2.5">
            <ShopLogo shop={shop} className="h-11 w-11" text="text-xl" />
            <span className="truncate font-display text-xl font-bold tracking-tight sm:text-2xl">{name}</span>
          </Link>
          <ShopNav base={L.home} accent={theme.to} variant="top" />
          <form action={L.products} className="ml-auto hidden h-11 min-w-0 flex-1 items-center overflow-hidden rounded-full border border-[#E2DEF3] bg-[#F6F4FD] md:flex lg:max-w-xs">
            <label htmlFor="shop-q" className="sr-only">Search products</label>
            <input id="shop-q" name="q" type="search" placeholder="Search products..." className="h-full min-w-0 flex-1 bg-transparent px-4 text-[15px] text-[#1B1640] placeholder:text-[#8A85A8] focus:outline-none" />
            <button type="submit" aria-label="Search" className="flex h-full w-12 items-center justify-center text-white" style={{ background: theme.to }}>
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <Link href={L.products} aria-label="Search products" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#F1EEFF] md:hidden">
              <Search className="h-5 w-5" aria-hidden="true" />
            </Link>
            <Link href={L.orders} aria-label={`My orders${pending ? ` (${pending} waiting for payment)` : ''}`} className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#F1EEFF]">
              <ShoppingCart className="h-6 w-6" style={{ color: theme.to }} aria-hidden="true" />
              <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[11px] font-bold text-white ring-2 ring-white">{pending}</span>
            </Link>
            {session ? (
              <form action={shopLogout}>
                <input type="hidden" name="shop" value={shop.shopSlug} />
                <button type="submit" aria-label="Log out" title="Log out" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#F1EEFF]">
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <Link href={L.login()} className="ml-1 hidden rounded-full px-4 py-2 text-sm font-semibold text-white sm:inline-flex" style={{ background: theme.to }}>
                Log in
              </Link>
            )}
            {!session && (
              <Link href={L.login()} aria-label="Log in" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#F1EEFF] sm:hidden">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
        <ShopNav base={L.home} accent={theme.to} variant="bar" />
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-line bg-panel/40">
        <div className="container-x grid gap-8 py-10 sm:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Link href={L.home} className="flex items-center gap-3">
              <ShopLogo shop={shop} className="h-10 w-10" text="text-lg" />
              <span className="font-display text-lg font-bold text-white">{name}</span>
            </Link>
            {shop.shopBio && <p className="mt-3 max-w-sm text-sm text-muted">{shop.shopBio}</p>}
          </div>
          <nav aria-label="Shop links" className="text-sm">
            <p className="font-semibold text-white">Shop</p>
            <ul className="mt-3 space-y-2 text-muted">
              <li><Link href={L.home} className="hover:text-white">Home</Link></li>
              <li><Link href={L.products} className="hover:text-white">Products</Link></li>
              <li><Link href={L.orders} className="hover:text-white">My orders</Link></li>
            </ul>
          </nav>
          <nav aria-label="Account links" className="text-sm">
            <p className="font-semibold text-white">Account</p>
            <ul className="mt-3 space-y-2 text-muted">
              {session ? (
                <li><Link href="/dashboard/wallet" className="hover:text-white">My wallet</Link></li>
              ) : (
                <>
                  <li><Link href={L.login()} className="hover:text-white">Log in</Link></li>
                  <li><Link href={L.signup()} className="hover:text-white">Create account</Link></li>
                </>
              )}
              <li><Link href="/terms" className="hover:text-white">Terms</Link></li>
              <li><Link href="/privacy" className="hover:text-white">Privacy</Link></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-line">
          <div className="container-x flex flex-col items-center justify-between gap-1 py-5 pb-28 text-[13px] text-muted sm:flex-row sm:pb-5">
            <p className="flex items-center gap-3">© {new Date().getFullYear()} {name} <ThemeToggle /></p>
            <p>
              Secure payments &amp; delivery by{' '}
              <Link href="/" className="underline-offset-2 hover:underline">DeeDee’s</Link>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
