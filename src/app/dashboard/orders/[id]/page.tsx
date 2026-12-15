import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { OrderStatus } from '@prisma/client';
import { ChevronLeft, ReceiptText } from 'lucide-react';
import { SiTelegram } from 'react-icons/si';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { naira } from '@/lib/format';
import { loginLine } from '@/lib/loginLine';
import { supportLink } from '@/lib/site';
import { confirmOrder, disputeOrder } from '@/app/actions/shop';
import { PlatformTile } from '@/components/PlatformIcon';
import CopyButton from '@/components/CopyButton';
import LoginBox from '@/components/LoginBox';
import LoginGuide from '@/components/LoginGuide';
import SubmitButton from '@/components/SubmitButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Order details', robots: { index: false } };

const PILL: Record<OrderStatus, [string, string]> = {
  COMPLETED: ['bg-[#0F3B2C] text-success', 'Completed'],
  ESCROW: ['bg-[#0F3B2C] text-success', 'Delivered'],
  DISPUTED: ['bg-[#3A1520] text-danger', 'Problem reported'],
  REFUNDED: ['bg-line text-soft', 'Refunded'],
};

const placed = (d: Date) => {
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Africa/Lagos' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos' }).replace(' ', '').toLowerCase();
  return `${date} · ${time}`;
};

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
    include: { listing: { select: { id: true, title: true, platform: true } }, checkout: { select: { reference: true, paystackRef: true } } },
  });
  if (!order) notFound();

  // One purchase can hold several logins: show them together
  const group = await prisma.order.findMany({
    where: {
      userId: user.id,
      ...(order.checkoutId ? { checkoutId: order.checkoutId } : order.supplierOrderRef ? { supplierOrderRef: order.supplierOrderRef } : { id: order.id }),
    },
    orderBy: { createdAt: 'asc' },
    include: { credential: { select: { login: true, secretEnc: true } } },
  });
  const so = order.supplierOrderRef ? await prisma.supplierOrder.findUnique({ where: { id: order.supplierOrderRef }, select: { source: true } }) : null;

  const statuses = group.map((o) => o.status);
  const status: OrderStatus = statuses.includes('DISPUTED') ? 'DISPUTED' : statuses.includes('ESCROW') ? 'ESCROW' : statuses.every((s) => s === 'REFUNDED') ? 'REFUNDED' : 'COMPLETED';
  const live = group.filter((o) => o.status !== 'REFUNDED');
  const lines = live.map((o) => {
    try {
      return loginLine(o.credential.login, decryptSecret(o.credential.secretEnc));
    } catch {
      return o.credential.login;
    }
  });
  const escrowIds = group.filter((o) => o.status === 'ESCROW').map((o) => o.id);
  const reference = order.checkout?.reference ?? `DD-${order.createdAt.getFullYear()}-${(order.supplierOrderRef ?? order.id).slice(-8).toUpperCase()}`;
  const source = so ? (so.source === 'api' ? 'API' : 'Wallet') : order.checkout ? (order.checkout.paystackRef ? 'Paystack' : 'Bank transfer') : 'Wallet';
  const total = group.reduce((a, o) => a + o.amount, 0);
  const [pillCls, pillLabel] = PILL[status];

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <Link href="/dashboard/orders" className="inline-flex items-center gap-0.5 text-[15px] font-semibold text-accent-text hover:text-white">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Orders
      </Link>

      <header className="flex items-start gap-4">
        <PlatformTile platform={order.listing.platform} size={72} className="shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[clamp(20px,4.5vw,28px)] font-bold leading-snug text-white">{order.listing.title}</h1>
          <p className="mt-2 flex items-center gap-1 font-mono text-[14px] text-muted">
            <span className="break-all">{reference}</span>
            <CopyButton value={reference} label="Order reference" />
          </p>
        </div>
      </header>

      <section aria-label="Order summary" className="card p-5 sm:p-6">
        <dl className="space-y-4 text-[16px]">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Status</dt>
            <dd><span className={`badge px-3 py-1 text-[13px] font-bold uppercase tracking-[0.1em] ${pillCls}`}>{pillLabel}</span></dd>
          </div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Quantity</dt><dd className="font-semibold text-white">{group.length}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Unit price</dt><dd className="text-white">{naira(order.amount)}</dd></div>
          <div className="flex items-end justify-between gap-3 border-t border-line pt-4">
            <dt className="text-lg font-bold text-white">Total</dt>
            <dd className="font-display text-2xl font-bold text-white">{naira(total)}</dd>
          </div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Placed</dt><dd className="text-right text-soft">{placed(order.createdAt)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Source</dt><dd className="font-semibold text-white">{source}</dd></div>
        </dl>
      </section>

      {lines.length > 0 ? (
        <>
          <LoginBox items={lines} filename={`${reference}-logins`} />
          <LoginGuide items={lines} platform={`${order.listing.platform} ${order.listing.title}`} />
        </>
      ) : (
        <p className="card p-6 text-center text-muted">This order was refunded to your wallet, so the logins are no longer shown.</p>
      )}

      {escrowIds.length > 0 && (
        <section aria-label="Confirm your order" className="card flex flex-wrap items-center gap-3 p-5">
          <p className="mr-auto text-sm text-muted">Checked the account{escrowIds.length > 1 ? 's' : ''}? <span className="text-[12px] text-placeholder">(auto-confirms 24h after purchase)</span></p>
          <form action={confirmOrder}>
            {escrowIds.map((x) => <input key={x} type="hidden" name="orderId" value={x} />)}
            <SubmitButton className="btn btn-primary btn-sm" pendingText="Saving…">It works</SubmitButton>
          </form>
        </section>
      )}

      <section aria-labelledby="help-h" className="card p-5 sm:p-6">
        <h2 id="help-h" className="font-display text-xl font-bold text-white">Something wrong with this order?</h2>
        <p className="mt-2 text-muted">
          Reach out to our support team and include this order reference: <span className="break-all font-mono font-semibold text-white">{reference}</span>
        </p>
        <div className="mt-5 space-y-3">
          {escrowIds.length > 0 && (
            <form action={disputeOrder}>
              {escrowIds.map((x) => <input key={x} type="hidden" name="orderId" value={x} />)}
              <SubmitButton className="btn btn-primary w-full py-3.5 text-base" pendingText="Sending…">Report a problem</SubmitButton>
            </form>
          )}
          <a
            href={supportLink(`Hi, I need help with order ${reference}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn w-full bg-[#229ED9] py-3.5 text-base text-white hover:brightness-110"
          >
            <SiTelegram className="h-5 w-5" aria-hidden="true" /> Telegram
          </a>
          <a href={`/receipt/${order.id}`} className="btn btn-ghost w-full py-3">
            <ReceiptText className="h-4 w-4" aria-hidden="true" /> View receipt
          </a>
        </div>
      </section>
    </div>
  );
}
