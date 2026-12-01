import { notFound, redirect } from 'next/navigation';
import { Package } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getShop, shopDisplayName, shopIsOpen, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import ShopProducts from '../ShopProducts';
import { shopItems } from '../data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Products' };

export default async function ShopProductsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const [{ slug }, { q }] = await Promise.all([params, searchParams]);
  const shop = await getShop(slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  if (!(await getSession())) redirect(L.login(L.products));
  const query = (q ?? '').slice(0, 80);
  const name = shopDisplayName(shop);
  const theme = shopTheme(shop.shopColor);
  const items = await shopItems(shop.id, shopIsOpen(shop));
  const inStock = items.reduce((a, i) => a + i.stock, 0);

  return (
    <div className="container-x py-8 sm:py-10">
      <div className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.18em]" style={{ color: theme.to }}>{name}</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">All products</h1>
        {inStock > 0 && <p className="mt-1 text-muted">{inStock.toLocaleString()} item{inStock === 1 ? '' : 's'} ready for instant delivery</p>}
      </div>
      {items.length ? (
        <ShopProducts items={items} buyBase={`${L.home}/p/`} loggedIn accent={theme.to} initialQuery={query} />
      ) : (
        <div className="card flex flex-col items-center p-10 text-center">
          <Package className="h-10 w-10 text-muted" aria-hidden="true" />
          <p className="mt-3 font-semibold text-white">{shopIsOpen(shop) ? 'New stock is on the way' : `${name} is taking a short break`}</p>
          <p className="mt-1 text-muted">Check back soon.</p>
        </div>
      )}
    </div>
  );
}
