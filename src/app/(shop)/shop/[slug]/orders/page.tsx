import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowRight, ChevronRight, Receipt } from 'lucide-react';
import type { CheckoutStatus } from '@prisma/client';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { formatDate, naira } from '@/lib/format';
import { getShop, shopDisplayName, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import { PlatformTile } from '@/components/PlatformIcon';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My orders' };

const STATUS: Record<CheckoutStatus, [string, string]> = {
  AWAITING_PAYMENT: ['bg-[#3D2E0A] text-warn', 'Waiting for payment'],
  UNDER_REVIEW: ['bg-[#3D2E0A] text-warn', 'Confirming payment'],
  COMPLETED: ['bg-[#0F3B2C] text-success', 'Delivered'],
  REJECTED: ['bg-[#3A1520] text-danger', 'Not confirmed'],
  EXPIRED: ['bg-line text-soft', 'Expired'],
  CANCELLED: ['bg-line text-soft', 'Cancelled'],
};

export default async function ShopOrdersPage({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  const session = await getSession();
  if (!session) redirect(L.login(L.orders));
  const theme = shopTheme(shop.shopColor);

  const checkouts = await prisma.checkout.findMany({
    where: { userId: session.uid, listing: { sellerId: shop.id } },
    orderBy: { createdAt: 'desc' },
    take: 60,
    select: { id: true, reference: true, quantity: true, amount: true, status: true, createdAt: true, listing: { select: { title: true, platform: true } } },
  });
  const delivered = checkouts.filter((c) => c.status === 'COMPLETED');
  const spent = delivered.reduce((a, c) => a + c.amount, 0);

  return (
    <div className="container-x space-y-6 py-8 sm:py-10">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.18em]" style={{ color: theme.to }}>{shopDisplayName(shop)}</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">My orders</h1>
        <p className="mt-1 text-muted">Tap an order to see your logins, pay, or report a problem.</p>
      </div>

      {checkouts.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="card p-4"><dt className="text-[13px] text-muted">Delivered orders</dt><dd className="mt-1 font-display text-2xl font-bold text-white">{delivered.length}</dd></div>
          <div className="card p-4"><dt className="text-[13px] text-muted">Total spent</dt><dd className="mt-1 font-display text-2xl font-bold text-white">{naira(spent)}</dd></div>
        </dl>
      )}

      {checkouts.length ? (
        <ul className="space-y-3">
          {checkouts.map((c) => {
            const [cls, label] = STATUS[c.status];
            return (
              <li key={c.id}>
                <Link href={L.checkout(c.id)} className="card flex items-center gap-4 p-4 transition hover:border-line2 sm:p-5">
                  <PlatformTile platform={c.listing.platform} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">{c.listing.title}</p>
                    <p className="text-[13px] text-muted">
                      {c.quantity} × · {naira(c.amount)} · {formatDate(c.createdAt)} · <span className="font-mono">{c.reference}</span>
                    </p>
                  </div>
                  <span className={`badge hidden shrink-0 sm:inline-flex ${cls}`}>{label}</span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                </Link>
                <span className={`badge mt-1.5 sm:hidden ${cls}`}>{label}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card flex flex-col items-center p-10 text-center">
          <Receipt className="h-10 w-10 text-muted" aria-hidden="true" />
          <p className="mt-3 font-semibold text-white">No orders yet</p>
          <p className="mt-1 text-muted">When you buy something here, it shows up on this page.</p>
          <Link href={L.products} className="btn theme-fixed mt-5 text-white hover:brightness-110" style={{ background: theme.to }}>
            Browse products <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}
