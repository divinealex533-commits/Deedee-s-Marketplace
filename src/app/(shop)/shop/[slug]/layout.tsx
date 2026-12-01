import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, LogIn, LogOut, Receipt } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getShop, shopDisplayName, shopIsOpen, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import { SITE_URL } from '@/lib/site';
import { shopLogout } from '@/app/actions/auth';
import ThemeToggle from '@/components/ThemeToggle';
import ShopLogo from './ShopLogo';
import ShopNav from './ShopNav';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) return { title: 'Shop not found' };
  const name = shopDisplayName(shop);
  const description = shop.shopBio || `Shop ${name}. Pay safely and get your login instantly.`;
  return {
    title: { default: name, template: `%s · ${name}` },
    description,
    openGraph: { title: name, description, type: 'website', url: `${SITE_URL}/shop/${shop.shopSlug}`, siteName: name },
  };
}

/** A seller's own website: their header, tabs and footer on every shop page. */
export default async function ShopSiteLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop?.shopSlug) notFound();
  const session = await getSession();
  const name = shopDisplayName(shop);
  const theme = shopTheme(shop.shopColor);
  const L = shopLinks(shop.shopSlug);

  return (
    <div className="flex min-h-screen flex-col bg-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur-lg">
        <div className="container-x flex h-16 items-center gap-3">
          <Link href={L.home} className="flex min-w-0 flex-1 items-center gap-3 md:flex-none">
            <ShopLogo shop={shop} className="h-10 w-10" text="text-lg" />
            <span className="flex min-w-0 items-center gap-1 font-display text-lg font-bold text-white">
              <span className="truncate">{name}</span>
              {shopIsOpen(shop) && <BadgeCheck className="h-5 w-5 shrink-0" style={{ color: theme.to }} aria-label="Verified seller" />}
            </span>
          </Link>
          <div className="hidden flex-1 justify-center md:flex">
            <ShopNav base={L.home} accent={theme.to} variant="top" />
          </div>
          <ThemeToggle />
          {session ? (
            <>
              <Link href={L.orders} className="btn theme-fixed hidden text-white hover:brightness-110 sm:inline-flex" style={{ background: theme.to }}>
                <Receipt className="h-4 w-4" aria-hidden="true" /> My orders
              </Link>
              <form action={shopLogout}>
                <input type="hidden" name="shop" value={shop.shopSlug} />
                <button type="submit" className="btn btn-ghost" aria-label="Log out">
                  <LogOut className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">Log out</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href={L.login()} className="btn btn-ghost">
                <LogIn className="h-4 w-4" aria-hidden="true" /> Log in
              </Link>
              <Link href={L.signup()} className="btn theme-fixed hidden text-white hover:brightness-110 sm:inline-flex" style={{ background: theme.to }}>
                Sign up
              </Link>
            </>
          )}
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
            <p>© {new Date().getFullYear()} {name}</p>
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
