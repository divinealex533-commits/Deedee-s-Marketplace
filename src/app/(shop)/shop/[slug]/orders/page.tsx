import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowRight, CheckCircle2, Clock, CreditCard, Hourglass, Package, Receipt, ShoppingBag, Wallet, XCircle } from 'lucide-react';
import { SiWhatsapp } from 'react-icons/si';
import type { CheckoutStatus } from '@prisma/client';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { formatDate, naira } from '@/lib/format';
import { whatsappLink } from '@/lib/site';
import { getShop, shopDisplayName, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import { PlatformTile } from '@/components/PlatformIcon';
import PushToggle from '@/components/PushToggle';
import { getVapid } from '@/lib/push';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My orders' };

type Tab = 'all' | 'topay' | 'processing' | 'delivered' | 'ended';
const TAB_STATUS: Record<Tab, CheckoutStatus[] | null> = {
  all: null,
  topay: ['AWAITING_PAYMENT'],
  processing: ['UNDER_REVIEW'],
  delivered: ['COMPLETED'],
  ended: ['REJECTED', 'EXPIRED', 'CANCELLED'],
};
const TABS: [Tab, string][] = [['all', 'All'], ['topay', 'To pay'], ['processing', 'Processing'], ['delivered', 'Delivered'], ['ended', 'Cancelled']];

const STATUS: Record<CheckoutStatus, { label: string; cls: string; icon: typeof Clock }> = {
  AWAITING_PAYMENT: { label: 'Waiting for payment', cls: 'bg-[#3D2E0A] text-warn', icon: Clock },
  UNDER_REVIEW: { label: 'Confirming payment', cls: 'bg-[#3D2E0A] text-warn', icon: Hourglass },
  COMPLETED: { label: 'Delivered', cls: 'bg-[#0F3B2C] text-success', icon: CheckCircle2 },
  REJECTED: { label: 'Not confirmed', cls: 'bg-[#3A1520] text-danger', icon: XCircle },
  EXPIRED: { label: 'Expired', cls: 'bg-line text-soft', icon: Clock },
  CANCELLED: { label: 'Cancelled', cls: 'bg-line text-soft', icon: XCircle },
};

export default async function ShopOrdersPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ show?: string }> }) {
  const [{ slug }, { show }] = await Promise.all([params, searchParams]);
  const shop = await getShop(slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  const session = await getSession();
  if (!session) redirect(L.login(L.orders));
  const theme = shopTheme(shop.shopColor);
  const name = shopDisplayName(shop);
  const tab: Tab = show && show in TAB_STATUS ? (show as Tab) : 'all';
  const pushKey = await getVapid().then((v) => v.publicKey).catch(() => null);

  const where = { userId: session.uid, listing: { sellerId: shop.id } };
  const [checkouts, counts, spentAgg, me] = await Promise.all([
    prisma.checkout.findMany({
      where: { ...where, ...(TAB_STATUS[tab] ? { status: { in: TAB_STATUS[tab]! } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 80,
      select: { id: true, reference: true, quantity: true, amount: true, status: true, createdAt: true, expiresAt: true, listing: { select: { id: true, title: true, platform: true } } },
    }),
    prisma.checkout.groupBy({ by: ['status'], where, _count: { _all: true } }),
    prisma.checkout.aggregate({ where: { ...where, status: 'COMPLETED' }, _sum: { amount: true, quantity: true } }),
    prisma.user.findUnique({ where: { id: session.uid }, select: { name: true, balance: true } }),
  ]);
  const count = (statuses: CheckoutStatus[] | null) => counts.filter((r) => !statuses || statuses.includes(r.status)).reduce((a, r) => a + r._count._all, 0);
  const firstName = (me?.name ?? '').split(' ')[0] || 'there';

  // Group by month for an easier history
  const groups = new Map<string, typeof checkouts>();
  for (const c of checkouts) {
    const key = c.createdAt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }

  const stats = [
    { icon: Receipt, label: 'Orders', value: count(null).toLocaleString() },
    { icon: Package, label: 'Items received', value: (spentAgg._sum.quantity ?? 0).toLocaleString() },
    { icon: ShoppingBag, label: 'Total spent', value: naira(spentAgg._sum.amount ?? 0) },
    { icon: Wallet, label: 'Wallet balance', value: naira(me?.balance ?? 0), href: '/dashboard/wallet' },
  ];

  return (
    <div className="container-x space-y-6 py-8 sm:py-10">
      {/* Header */}
      <section className="theme-fixed relative overflow-hidden rounded-3xl p-6 text-white sm:p-8" style={{ background: `linear-gradient(130deg, ${theme.from}, ${theme.via} 60%, ${theme.to})` }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white/75">Hi {firstName} 👋</p>
            <h1 className="mt-1 font-display text-[clamp(28px,5vw,40px)] font-extrabold leading-tight">My orders</h1>
            <p className="mt-1 text-white/80">Everything you’ve bought from {name}, with your logins.</p>
          </div>
          <Link href={L.products} className="btn bg-white px-5 py-3 font-semibold hover:bg-white/90" style={{ color: theme.ink }}>
            Buy more <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {pushKey && <PushToggle publicKey={pushKey} what="when your order is ready, or you have an unpaid order waiting" />}

      {/* Numbers */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ icon: Icon, label, value, href }) => {
          const inner = (
            <>
              <Icon className="h-5 w-5" style={{ color: theme.to }} aria-hidden="true" />
              <dd className="mt-2 truncate font-display text-xl font-bold text-white sm:text-2xl">{value}</dd>
              <dt className="text-[13px] text-muted">{label}{href ? ' · Top up' : ''}</dt>
            </>
          );
          return href ? (
            <Link key={label} href={href} className="card block p-4 transition hover:border-line2">{inner}</Link>
          ) : (
            <div key={label} className="card p-4">{inner}</div>
          );
        })}
      </dl>

      {/* Tabs */}
      <nav aria-label="Filter orders" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        {TABS.map(([k, label]) => {
          const on = k === tab;
          const n = count(TAB_STATUS[k]);
          return (
            <Link
              key={k}
              href={k === 'all' ? L.orders : `${L.orders}?show=${k}`}
              aria-current={on ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? 'border-transparent text-white' : 'border-line2 bg-panel text-soft hover:text-white'}`}
              style={on ? { background: theme.to } : undefined}
            >
              {label}
              <span className={`rounded-full px-1.5 text-[12px] ${on ? 'bg-white/20' : 'bg-line'}`}>{n}</span>
            </Link>
          );
        })}
      </nav>

      {/* List */}
      {checkouts.length ? (
        <div className="space-y-6">
          {[...groups.entries()].map(([month, list]) => (
            <section key={month} aria-label={month}>
              <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-muted">{month}</h2>
              <ul className="space-y-3">
                {list.map((c) => {
                  const st = STATUS[c.status];
                  const Icon = st.icon;
                  const action =
                    c.status === 'AWAITING_PAYMENT' ? { label: 'Pay now', icon: CreditCard, href: L.checkout(c.id), strong: true }
                    : c.status === 'COMPLETED' ? { label: 'View logins', icon: CheckCircle2, href: L.checkout(c.id), strong: true }
                    : c.status === 'UNDER_REVIEW' ? { label: 'View status', icon: Hourglass, href: L.checkout(c.id), strong: false }
                    : { label: 'Buy again', icon: ShoppingBag, href: L.product(c.listing.id), strong: false };
                  return (
                    <li key={c.id} className="card overflow-hidden">
                      <Link href={L.checkout(c.id)} className="flex items-start gap-4 p-4 transition hover:bg-panel2/40 sm:p-5">
                        <PlatformTile platform={c.listing.platform} size={52} />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-semibold leading-snug text-white">{c.listing.title}</p>
                          <p className="mt-1 text-[13px] text-muted">
                            {c.quantity} item{c.quantity === 1 ? '' : 's'} · {formatDate(c.createdAt)} · <span className="font-mono">#{c.reference}</span>
                          </p>
                          <span className={`badge mt-2 inline-flex items-center gap-1 ${st.cls}`}><Icon className="h-3.5 w-3.5" aria-hidden="true" /> {st.label}</span>
                        </div>
                        <span className="shrink-0 font-display text-lg font-bold text-white">{naira(c.amount)}</span>
                      </Link>
                      <div className="flex items-center justify-between gap-3 border-t border-line bg-panel2/40 px-4 py-2.5 sm:px-5">
                        <span className="text-[13px] text-muted">
                          {c.status === 'AWAITING_PAYMENT' ? `Reserved until ${c.expiresAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' })}` : c.status === 'COMPLETED' ? 'Your logins are saved here' : c.status === 'UNDER_REVIEW' ? 'Usually confirmed within minutes' : 'Nothing was charged'}
                        </span>
                        <Link
                          href={action.href}
                          className={`btn btn-sm shrink-0 ${action.strong ? 'theme-fixed text-white hover:brightness-110' : 'btn-ghost'}`}
                          style={action.strong ? { background: theme.to } : undefined}
                        >
                          <action.icon className="h-4 w-4" aria-hidden="true" /> {action.label}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="card flex flex-col items-center p-10 text-center">
          <span className="theme-fixed flex h-16 w-16 items-center justify-center rounded-2xl text-white" style={{ background: `linear-gradient(140deg, ${theme.via}, ${theme.to})` }}>
            <Receipt className="h-8 w-8" aria-hidden="true" />
          </span>
          <p className="mt-4 font-display text-xl font-bold text-white">{tab === 'all' ? 'No orders yet' : 'Nothing here'}</p>
          <p className="mt-1 max-w-sm text-muted">{tab === 'all' ? `When you buy from ${name}, your orders and logins show up here.` : 'No orders with this status.'}</p>
          <Link href={L.products} className="btn theme-fixed mt-5 text-white hover:brightness-110" style={{ background: theme.to }}>
            Browse products <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Help */}
      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white">Problem with an order?</p>
          <p className="text-sm text-muted">Open the order and tap Report a problem, or chat with support. If it isn’t as described, you get a refund to your wallet.</p>
        </div>
        <a href={whatsappLink(`Hi, I need help with an order from ${name}`)} target="_blank" rel="noopener noreferrer" className="btn shrink-0 bg-whatsapp text-white hover:brightness-110">
          <SiWhatsapp className="h-4 w-4" aria-hidden="true" /> Chat with support
        </a>
      </section>
    </div>
  );
}
