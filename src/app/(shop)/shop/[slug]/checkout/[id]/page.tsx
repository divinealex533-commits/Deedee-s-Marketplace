import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getShop, shopDisplayName, shopIsOpen, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import CheckoutView from '@/app/dashboard/checkout/[id]/CheckoutView';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout' };

export default async function ShopCheckoutPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ paid?: string; payerror?: string }> }) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);
  const shop = await getShop(slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  if (!(await getSession())) redirect(L.login(L.checkout(id)));
  const t = shopTheme(shop.shopColor);
  const brand = { name: shopDisplayName(shop), from: t.from, via: t.via, to: t.to, ink: t.ink, verified: shopIsOpen(shop) };
  return (
    <div className="container-x space-y-6 py-8 sm:py-10">
      <CheckoutView id={id} sp={sp} brand={brand} links={{ orders: L.orders, buyAgain: (l) => L.product(l) }} />
    </div>
  );
}
