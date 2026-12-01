import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getShop, shopLinks } from '@/lib/shop';
import CheckoutView from '@/app/dashboard/checkout/[id]/CheckoutView';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout' };

export default async function ShopCheckoutPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ paid?: string; payerror?: string }> }) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);
  const shop = await getShop(slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  if (!(await getSession())) redirect(L.login(L.checkout(id)));
  return (
    <div className="container-x space-y-6 py-8 sm:py-10">
      <CheckoutView id={id} sp={sp} links={{ orders: L.orders, buyAgain: (l) => L.product(l) }} />
    </div>
  );
}
