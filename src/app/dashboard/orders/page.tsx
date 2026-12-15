import Link from 'next/link';
import type { CheckoutStatus } from '@prisma/client';
import { ArrowRight, ClipboardCheck, PackageOpen } from 'lucide-react';
import { SupportBox } from '@/components/SupportBox';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { expireCheckouts, sweepPaystackPayments } from '@/lib/checkout';
import { formatDate, naira } from '@/lib/format';
import { PlatformTile } from '@/components/PlatformIcon';
import OrderCard from '../OrderCard';

export const metadata = { title: 'My orders' };

const CHECKOUT_BADGE: Record<CheckoutStatus, [string, string]> = {
  AWAITING_PAYMENT: ['bg-[#3D2E0A] text-warn', 'Waiting for payment'],
  UNDER_REVIEW: ['bg-[#10294A] text-[#7DB8FF]', 'Payment under review'],
  COMPLETED: ['bg-[#0F3B2C] text-success', 'Delivered'],
  REJECTED: ['bg-[#3A1520] text-danger', 'Payment not confirmed'],
  EXPIRED: ['bg-line text-soft', 'Expired'],
  CANCELLED: ['bg-line text-soft', 'Cancelled'],
};

const TABS = [
  ['all', 'All'],
  ['processing', 'Processing'],
  ['delivered', 'Delivered'],
  ['refunded', 'Refunded'],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ processing?: string; show?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  await sweepPaystackPayments(user.id).catch(() => 0);
  await expireCheckouts().catch(() => 0);

  const tab: Tab = (TABS.find(([k]) => k === sp.show)?.[0] ?? 'all') as Tab;
  const [processing, checkouts, orders, myReviews, refundedSupplier] = await Promise.all([
    prisma.supplierOrder.findMany({
      where: { userId: user.id, status: { in: ['PENDING', 'AWAITING_LOGINS'] } },
      orderBy: { createdAt: 'desc' },
      include: { listing: { select: { title: true, platform: true } } },
    }),
    prisma.checkout.findMany({
      where: { userId: user.id, status: { not: 'COMPLETED' } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { listing: { select: { title: true, platform: true } } },
    }),
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { listing: { select: { id: true, title: true, platform: true } } },
    }),
    prisma.review.findMany({ where: { userId: user.id }, select: { listingId: true, rating: true, comment: true } }),
    prisma.supplierOrder.findMany({
      where: { userId: user.id, status: 'REFUNDED' },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { listing: { select: { title: true, platform: true } } },
    }),
  ]);
  const reviewFor = new Map(myReviews.map((r) => [r.listingId, { rating: r.rating, comment: r.comment }]));
  const active = checkouts.filter((c) => c.status === 'AWAITING_PAYMENT' || c.status === 'UNDER_REVIEW');
  const ended = checkouts.filter((c) => !active.includes(c));
  const delivered = orders.filter((o) => o.status !== 'REFUNDED');
  const refunded = orders.filter((o) => o.status === 'REFUNDED');
  const counts: Record<Tab, number> = {
    all: processing.length + active.length + orders.length + refundedSupplier.length,
    processing: processing.length + active.length,
    delivered: delivered.length,
    refunded: refunded.length + refundedSupplier.length,
  };
  const show = (t: Tab) => tab === 'all' || tab === t;
  const shownOrders = tab === 'delivered' ? delivered : tab === 'refunded' ? refunded : orders;

  return (
    <>
      <section className="theme-fixed relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#1B1747] to-[#14112E] p-6 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-accent/40 blur-3xl" />
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent"><ClipboardCheck className="h-7 w-7" aria-hidden="true" /></span>
        <div className="relative min-w-0 flex-1">
          <h1 className="font-display text-3xl font-bold">My orders</h1>
          <p className="mt-0.5 text-white/75">Your logins are here. Tap View logins to copy or download them.</p>
        </div>
        <Link href="/dashboard/marketplace" className="btn relative bg-white text-[#2E1FA0] hover:bg-white/90">Buy more <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
      </section>

      <nav aria-label="Filter orders" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={k === 'all' ? '/dashboard/orders' : `/dashboard/orders?show=${k}`}
            aria-current={tab === k ? 'page' : undefined}
            className={`shrink-0 rounded-full border px-4 py-2.5 text-sm font-semibold transition ${tab === k ? 'border-accent bg-accent text-white' : 'border-line2 bg-panel text-soft hover:border-accent hover:text-white'}`}
          >
            {label} ({counts[k]})
          </Link>
        ))}
      </nav>

      {sp.processing && <p role="status" className="alert-ok">Payment received from your wallet. Your order is being processed and the logins will appear here shortly.</p>}

      {show('processing') && processing.length > 0 && (
        <section aria-labelledby="processing" className="space-y-3">
          <h2 id="processing" className="text-lg font-semibold text-white">Processing</h2>
          {processing.map((o) => (
            <div key={o.id} className="card flex flex-wrap items-center gap-4 p-4">
              <PlatformTile platform={o.listing.platform} size={44} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-white">{o.quantity} × {o.listing.title}</div>
                <div className="text-[13px] text-muted">{naira(o.unitPrice * o.quantity)} paid · {formatDate(o.createdAt)}</div>
              </div>
              <span className="badge bg-[#10294A] text-[#7DB8FF]">Preparing your logins</span>
            </div>
          ))}
          <p className="text-[13px] text-muted">Usually ready within minutes. If it can’t be delivered, your money goes back to your wallet automatically.</p>
        </section>
      )}

      {show('processing') && active.length > 0 && (
        <section aria-labelledby="pending" className="space-y-3">
          <h2 id="pending" className="text-lg font-semibold text-white">In progress</h2>
          {active.map((c) => {
            const [cls, label] = CHECKOUT_BADGE[c.status];
            return (
              <Link key={c.id} href={`/dashboard/checkout/${c.id}`} className="card group flex flex-wrap items-center gap-4 p-5 transition hover:border-line2">
                <PlatformTile platform={c.listing.platform} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white">{c.quantity} × {c.listing.title}</div>
                  <div className="text-[13px] text-muted"><span className="font-mono">{c.reference}</span> · {naira(c.amount)} · {formatDate(c.createdAt)}</div>
                </div>
                <span className={`badge ${cls}`}>{label}</span>
                <span className="flex items-center gap-1 text-sm font-semibold text-accent-text">
                  {c.status === 'AWAITING_PAYMENT' ? 'Pay now' : 'View'} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </section>
      )}

      {tab !== 'processing' && (
      <section aria-labelledby="delivered" className="card p-6">
        <h2 id="delivered" className="mb-4 text-lg font-semibold text-white">{tab === 'refunded' ? 'Refunded orders' : 'Delivered logins'}</h2>
        {shownOrders.length ? (
          <div className="space-y-3">
            {shownOrders.map((o) => (
              <OrderCard
                key={o.id}
                id={o.id}
                href={`/dashboard/orders/${o.id}`}
                listingId={o.listing.id}
                review={reviewFor.get(o.listing.id) ?? null}
                title={o.listing.title}
                platform={o.listing.platform}
                amount={naira(o.amount)}
                date={formatDate(o.createdAt)}
                status={o.status}
              />
            ))}
          </div>
        ) : (
          <div className="py-10 text-center">
            <PackageOpen className="mx-auto h-10 w-10 text-placeholder" aria-hidden="true" />
            <p className="mt-3 text-muted">{tab === 'refunded' ? 'No refunded logins.' : 'Nothing delivered yet. Your logins appear here once payment is confirmed.'}</p>
          </div>
        )}
      </section>
      )}

      {tab === 'processing' && counts.processing === 0 && (
        <p className="card p-8 text-center text-muted">Nothing processing right now.</p>
      )}

      {show('refunded') && refundedSupplier.length > 0 && (
        <section aria-labelledby="refunded-sup" className="card p-6">
          <h2 id="refunded-sup" className="mb-3 text-lg font-semibold text-white">Refunded to your wallet</h2>
          <ul>
            {refundedSupplier.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-4 border-t border-line py-3 first:border-t-0">
                <PlatformTile platform={o.listing.platform} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-white">{o.quantity} × {o.listing.title}</div>
                  <div className="text-[13px] text-muted">{naira(o.unitPrice * o.quantity)} returned to your wallet · {formatDate(o.createdAt)}</div>
                </div>
                <span className="badge bg-line text-soft">Refunded</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'all' && ended.length > 0 && (
        <section aria-labelledby="past" className="card p-6">
          <h2 id="past" className="mb-3 text-lg font-semibold text-white">Past checkouts</h2>
          <ul>
            {ended.map((c) => {
              const [cls, label] = CHECKOUT_BADGE[c.status];
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
                  <Link href={`/dashboard/checkout/${c.id}`} className="min-w-0 hover:text-white">
                    <div className="text-white">{c.quantity} × {c.listing.title}</div>
                    <div className="text-[13px] text-muted"><span className="font-mono">{c.reference}</span> · {naira(c.amount)} · {formatDate(c.createdAt)}</div>
                  </Link>
                  <span className={`badge ${cls}`}>{label}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <Link href="/dashboard/recover" className="card flex items-center gap-4 p-5 transition hover:border-accent">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-xl" aria-hidden="true">🛟</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-white">Paid but didn’t get your order?</span>
          <span className="block text-[13px] text-muted">Recover a Paystack payment with your reference or email</span>
        </span>
        <ArrowRight className="h-5 w-5 shrink-0 text-accent-text" aria-hidden="true" />
      </Link>
      <SupportBox message="Hi, I need help with an order" />
    </>
  );
}
