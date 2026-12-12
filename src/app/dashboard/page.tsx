import Link from 'next/link';
import SisterSiteBanner from '@/components/SisterSiteBanner';
import PushToggle from '@/components/PushToggle';
import { getVapid } from '@/lib/push';
import VerifyBanner from '@/components/VerifyBanner';
import { unstable_cache } from 'next/cache';
import {
  ArrowRight, Check, Gift, Headphones, Package, ShoppingBag, Sparkles, Wallet,
} from 'lucide-react';
import { SiTelegram } from 'react-icons/si';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { autoCompleteOrders } from '@/lib/orders';
import { formatDate, initials, naira, timeAgo } from '@/lib/format';
import { displayBalance } from '@/lib/displayBalance';
import { SITE_URL, tgLink } from '@/lib/site';
import CopyButton from '@/components/CopyButton';
import { PlatformTile } from '@/components/PlatformIcon';
import WelcomeToast from '@/components/WelcomeToast';
import { getReferralConfig, getTelegramConfig } from '@/lib/settings';
import { getGiveawayConfig, giveawayPhase, myGiveawayStats } from '@/lib/giveaway';
import OrderCard from './OrderCard';
import ModeSwitch from '@/components/ModeSwitch';
import { currentMode } from '@/lib/mode';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Dashboard' };

/** A few products in stock right now, for the "Fresh in stock" row. Cached for a minute. */
const getFreshStock = unstable_cache(
  async () => {
    const select = { id: true, title: true, platform: true, price: true } as const;
    const [own, sup] = await Promise.all([
      prisma.listing.findMany({ where: { active: true, supplier: null, credentials: { some: { status: 'AVAILABLE' } } }, orderBy: { createdAt: 'desc' }, take: 3, select }),
      prisma.listing.findMany({ where: { active: true, supplier: { not: null }, supplierStock: { gt: 20 }, supplierCost: { gte: 10000 } }, orderBy: { supplierStock: 'desc' }, take: 6, select }),
    ]);
    return [...own, ...sup].slice(0, 8);
  },
  ['dashboard-fresh-stock'],
  { revalidate: 60 },
);

/** "Good morning" etc. in Lagos time */
function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', hour12: false }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ bought?: string; welcome?: string; disputed?: string }>;
}) {
  const user = await requireUser();
  const pushKey = await getVapid().then((v) => v.publicKey).catch(() => null);
  const sp = await searchParams;
  const mode = await currentMode(user);
  if (mode === 'seller') redirect('/dashboard/seller');
  const [telegram, referral, giveaway] = await Promise.all([getTelegramConfig(), getReferralConfig(), getGiveawayConfig()]);
  const giveawayOn = giveaway.enabled && giveawayPhase(giveaway) === 'live';
  const myGiveaway = giveawayOn ? await myGiveawayStats(giveaway, user.id).catch(() => null) : null;
  await autoCompleteOrders().catch(() => 0);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const fourWeeksAgo = new Date(now.getTime() - 28 * 86400000);
  const since = monthStart < fourWeeksAgo ? monthStart : fourWeeksAgo;

  const [orders, recentTx, lastTopUp, funded, fresh, processing, referrals] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id },
      include: { listing: { select: { id: true, title: true, platform: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.transaction.findMany({ where: { userId: user.id, status: 'SUCCESS', createdAt: { gte: since } }, select: { type: true, amount: true, createdAt: true } }),
    prisma.transaction.findFirst({ where: { userId: user.id, type: 'FUNDING', status: 'SUCCESS' }, orderBy: { createdAt: 'desc' }, select: { amount: true, createdAt: true } }),
    prisma.transaction.count({ where: { userId: user.id, type: 'FUNDING', status: 'SUCCESS' } }),
    getFreshStock(),
    prisma.supplierOrder.findMany({
      where: { userId: user.id, status: { in: ['PENDING', 'AWAITING_LOGINS'] } },
      orderBy: { createdAt: 'desc' },
      take: 3,
      include: { listing: { select: { title: true, platform: true } } },
    }),
    prisma.user.count({ where: { referredById: user.id } }),
  ]);

  const myReviews = await prisma.review.findMany({ where: { userId: user.id }, select: { listingId: true, rating: true, comment: true } });
  const reviewFor = new Map(myReviews.map((r) => [r.listingId, { rating: r.rating, comment: r.comment }]));
  const awaiting = orders.filter((o) => o.status === 'ESCROW').length;
  const firstName = user.name.split(' ')[0];
  const balance = displayBalance(user);

  // This month: spent, orders, refunded (from the wallet history)
  const thisMonth = recentTx.filter((t) => t.createdAt >= monthStart);
  const spentMonth = -thisMonth.filter((t) => t.type === 'PURCHASE').reduce((a, t) => a + t.amount, 0);
  const refundedMonth = thisMonth.filter((t) => t.type === 'REFUND').reduce((a, t) => a + t.amount, 0);
  const ordersMonth = orders.filter((o) => o.createdAt >= monthStart).length;
  // Spending per week, last 4 weeks (oldest first)
  const weeks = [3, 2, 1, 0].map((w) => {
    const from = now.getTime() - (w + 1) * 7 * 86400000;
    const to = now.getTime() - w * 7 * 86400000;
    return -recentTx.filter((t) => t.type === 'PURCHASE' && t.createdAt.getTime() > from && t.createdAt.getTime() <= to).reduce((a, t) => a + t.amount, 0);
  });
  const maxWeek = Math.max(...weeks, 1);
  const monthName = now.toLocaleString('en-GB', { month: 'long', timeZone: 'Africa/Lagos' });

  // First-time checklist
  const checklist = [
    { done: funded > 0 || balance > 0, label: 'Fund your wallet', hint: 'Bank transfer + receipt', href: '/dashboard/wallet' },
    { done: orders.length > 0, label: 'Buy your first account', hint: 'Preview before you pay', href: '/dashboard/marketplace' },
    ...(telegram.channel ? [{ done: false, label: 'Join our Telegram channel', hint: 'New stock and deals first', href: tgLink(telegram.channel), external: true }] : []),
  ];
  const showChecklist = orders.length === 0;
  const doneCount = checklist.filter((c) => c.done).length;

  const actions = [
    { href: '/dashboard/marketplace', label: 'Shop', icon: ShoppingBag, tone: 'from-[#8B73FF] to-[#4A2FD6]' },
    { href: '/dashboard/orders', label: 'Orders', icon: Package, tone: 'from-[#60A5FA] to-[#1D4ED8]' },
    { href: '/dashboard/referrals', label: 'Refer', icon: Gift, tone: 'from-[#F472B6] to-[#BE185D]' },
    { href: '/dashboard/support', label: 'Help', icon: Headphones, tone: 'from-[#34D399] to-[#0E7C4A]' },
  ];
  const refLink = `${SITE_URL}/signup?ref=${user.referralCode}`;

  return (
    <>
      {(sp.welcome === 'new' || sp.welcome === 'back') && <WelcomeToast kind={sp.welcome} name={firstName} channel={telegram.channel} />}

      {sp.bought && (
        <p role="status" className="alert-ok">
          Purchase complete. Your login details are below. Check the account, then tap “It works” or report a problem.
        </p>
      )}
      {sp.disputed && <p role="status" className="alert-ok">Thanks for letting us know. Our team will review it and contact you shortly.</p>}

      {/* ── Greeting ── */}
      <section className="flex items-center gap-3">
        <Link href="/dashboard/settings#photo" aria-label="Your profile photo" className="theme-fixed flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-accent to-[#8B72FF] text-lg font-bold text-white ring-2 ring-accent/40">
          {user.avatarAt ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/avatars/${user.id}?v=${user.avatarAt.getTime()}`} alt="" className="h-full w-full object-cover" />
          ) : (
            <span aria-hidden="true">{initials(user.name)}</span>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">{greeting()}</p>
          <h1 className="truncate font-display text-2xl font-bold text-white">{firstName}</h1>
        </div>
        {awaiting > 0 && (
          <Link href="/dashboard/orders" className="badge bg-[#3D2E0A] text-warn">{awaiting} to check</Link>
        )}
      </section>

      <ModeSwitch isSeller={user.accountType === 'SELLER'} mode={mode} />

      {/* ── Wallet card ── */}
      <section className="theme-fixed relative overflow-hidden rounded-[28px] bg-gradient-to-br from-accent via-[#5236D6] to-[#2A1A8F] p-6 text-white shadow-2xl shadow-accent/30 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:32px_32px]" />
        <div className="relative">
          <div className="flex items-center justify-between">
            <p className="text-sm text-white/80">Wallet balance</p>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{user.accountType === 'SELLER' ? 'Seller' : 'Buyer'}</span>
          </div>
          <p className="mt-2 font-display text-[clamp(38px,7vw,56px)] font-bold leading-none tracking-tight">{naira(balance)}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:max-w-md">
            <Link href="/dashboard/wallet" className="btn whitespace-nowrap bg-white px-3 font-semibold text-[#2A1A8F] hover:bg-white/90">
              <Wallet className="h-4 w-4" aria-hidden="true" /> Fund wallet
            </Link>
            <Link href="/dashboard/marketplace" className="btn whitespace-nowrap border border-white/40 bg-white/10 px-3 font-semibold text-white hover:bg-white/20">
              Shop now <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-white/20 pt-4 text-sm text-white/80">
            <span>{lastTopUp ? `Last top-up: ${naira(lastTopUp.amount)} · ${timeAgo(lastTopUp.createdAt)}` : 'No top-ups yet'}</span>
            <Link href="/dashboard/wallet" className="font-semibold text-white">History ›</Link>
          </div>
        </div>
      </section>

      {/* ── Shortcuts ── */}
      <nav aria-label="Shortcuts" className="grid grid-cols-4 gap-3">
        {actions.map(({ href, label, icon: Icon, tone }) => (
          <Link key={href} href={href} className="group flex flex-col items-center gap-2 rounded-2xl border border-line bg-panel p-3 text-center transition hover:-translate-y-0.5 hover:border-line2 sm:p-4">
            <span className={`theme-fixed flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${tone} shadow-lg shadow-black/30 transition group-hover:scale-105`}>
              <Icon className="h-6 w-6 text-white" aria-hidden="true" />
            </span>
            <span className="text-[13px] font-semibold text-soft">{label}</span>
          </Link>
        ))}
      </nav>

      {/* ── Sister site: ElmaBoost ── */}
      {pushKey && user.role !== 'ADMIN' && <PushToggle publicKey={pushKey} what="when your deposit is approved, your order is ready, or you have an unpaid order waiting" />}

      <SisterSiteBanner compact />
      <VerifyBanner />

      {/* ── Getting started (until the first purchase) ── */}
      {showChecklist && (
        <section aria-labelledby="start" className="glow-card card p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="start" className="flex items-center gap-2 text-lg font-semibold text-white"><Sparkles className="h-5 w-5 text-accent-text" aria-hidden="true" /> Get started</h2>
            <span className="text-sm text-muted">{doneCount}/{checklist.length} done</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div className="h-full rounded-full bg-gradient-to-r from-accent to-success transition-all" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
          </div>
          <ol className="mt-4 space-y-2.5">
            {checklist.map((c, i) => {
              const inner = (
                <>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${c.done ? 'bg-success text-[#052E1F]' : 'bg-accent/15 text-accent-text'}`}>
                    {c.done ? <Check className="h-5 w-5" aria-label="Done" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block font-semibold ${c.done ? 'text-muted line-through' : 'text-white'}`}>{c.label}</span>
                    <span className="block text-[13px] text-muted">{c.hint}</span>
                  </span>
                  {!c.done && <ArrowRight className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />}
                </>
              );
              const cls = 'flex items-center gap-3 rounded-2xl border border-line bg-panel2 p-3 transition hover:border-accent/60';
              return (
                <li key={c.label}>
                  {'external' in c && c.external ? (
                    <a href={c.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
                  ) : (
                    <Link href={c.href} className={cls}>{inner}</Link>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* ── This month ── */}
      <section aria-labelledby="month" className="card p-5 sm:p-6">
        <div className="flex items-baseline justify-between">
          <h2 id="month" className="text-lg font-semibold text-white">This month</h2>
          <span className="text-sm text-muted">{monthName}</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[
            { label: 'Spent', value: naira(spentMonth) },
            { label: 'Orders', value: ordersMonth.toLocaleString() },
            { label: 'Refunded', value: naira(refundedMonth) },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-2xl bg-panel2 p-3">
              <div className="text-[13px] text-muted">{label}</div>
              <div className="mt-1 truncate font-display text-lg font-bold text-white">{value}</div>
            </div>
          ))}
        </div>
        <div className="mt-5 flex h-20 items-end gap-2" role="img" aria-label={`Spending per week, last 4 weeks: ${weeks.map((w) => naira(w)).join(', ')}`}>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
              <div
                className={`w-full rounded-t-lg ${i === 3 ? 'bg-accent' : 'bg-line2'}`}
                style={{ height: `${Math.max(6, Math.round((w / maxWeek) * 100))}%` }}
                title={naira(w)}
              />
            </div>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-4 text-center text-[11px] text-muted">
          <span>3 weeks ago</span><span>2 weeks ago</span><span>Last week</span><span>This week</span>
        </div>
      </section>

      {/* ── Recent orders ── */}
      <section aria-labelledby="mine" className="card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="mine" className="text-lg font-semibold text-white">Recent orders</h2>
          {orders.length > 0 && <Link href="/dashboard/orders" className="text-sm font-semibold text-accent-text">See all</Link>}
        </div>
        {processing.length > 0 && (
          <ul className="mb-3 space-y-2">
            {processing.map((o) => (
              <li key={o.id} className="flex items-center gap-3 rounded-2xl border border-line bg-panel2 p-3">
                <PlatformTile platform={o.listing.platform} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-white">{o.quantity} × {o.listing.title}</div>
                  <div className="text-[13px] text-accent-text">Processing · {naira(o.unitPrice * o.quantity)}</div>
                </div>
                <span className="text-[12px] text-muted">~ minutes</span>
              </li>
            ))}
          </ul>
        )}
        {orders.length ? (
          <div className="space-y-3">
            {orders.slice(0, 3).map((o) => (
              <OrderCard
                key={o.id}
                id={o.id}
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
        ) : processing.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15"><Package className="h-7 w-7 text-accent-text" aria-hidden="true" /></span>
            <p className="mt-3 font-semibold text-white">No orders yet</p>
            <p className="mt-1 text-muted">Everything you buy shows up here, ready to copy.</p>
          </div>
        ) : null}
      </section>

      {/* ── Fresh in stock ── */}
      {fresh.length > 0 && (
        <section aria-labelledby="fresh">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="fresh" className="text-lg font-semibold text-white">Fresh in stock</h2>
            <Link href="/dashboard/marketplace" className="text-sm font-semibold text-accent-text">Marketplace</Link>
          </div>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {fresh.map((p) => (
              <Link key={p.id} href={`/dashboard/marketplace/${p.id}`} className="flex w-40 shrink-0 flex-col gap-2.5 rounded-2xl border border-line bg-panel p-3 transition hover:-translate-y-0.5 hover:border-accent">
                <PlatformTile platform={p.platform} size={44} />
                <span className="line-clamp-2 min-h-[2.5em] text-sm font-semibold leading-tight text-white">{p.title}</span>
                <span className="font-display font-bold text-accent-text">{naira(p.price)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Giveaway progress ── */}
      {giveawayOn && myGiveaway && (
        <Link href="/giveaway" className="theme-fixed relative block overflow-hidden rounded-[24px] bg-gradient-to-br from-[#1E1466] via-[#3A22B8] to-accent p-5 text-white shadow-xl shadow-accent/20">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#FCD34D]/25 blur-2xl" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-[#FCD34D]">🏆 Referral giveaway</p>
              <p className="mt-1 font-display text-xl font-bold">Win an {giveaway.prizes[0]}</p>
            </div>
            <div className="shrink-0 text-right">
              <div className="font-display text-2xl font-bold">{myGiveaway.qualified}<span className="text-base text-white/70"> / {giveaway.minReferrals}</span></div>
              <div className="text-[12px] text-white/75">{myGiveaway.rank ? `You’re #${myGiveaway.rank}` : 'Counted referrals'}</div>
            </div>
          </div>
          <div className="relative mt-4 h-2.5 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
            <div className="h-full rounded-full bg-[#FCD34D]" style={{ width: `${Math.min(100, (myGiveaway.qualified / giveaway.minReferrals) * 100)}%` }} />
          </div>
          <p className="relative mt-2 text-[13px] text-white/80">Friends who join with your link and deposit {naira(giveaway.minDeposit * 100)}+ count. Tap for details ›</p>
        </Link>
      )}

      {/* ── Invite friends + Telegram ── */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <section aria-labelledby="invite" className="card min-w-0 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="invite" className="font-semibold text-white">Invite friends, earn rewards</h2>
            <span className="text-sm font-semibold text-accent-text">{referrals} joined</span>
          </div>
          {referral.enabled && (
            <p className="mt-1 text-sm text-muted">Get {referral.percent}% of a friend’s first deposit (up to {naira(referral.maxBonus * 100)}).</p>
          )}
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-ink px-3 py-2">
            <code className="min-w-0 flex-1 truncate text-[13px] text-soft">{refLink}</code>
            <CopyButton value={refLink} label="Referral link" />
          </div>
        </section>
        {telegram.channel && (
          <a href={tgLink(telegram.channel)} target="_blank" rel="noopener noreferrer" className="card flex items-center gap-4 p-5 transition hover:border-[#229ED9]">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#229ED9]"><SiTelegram className="h-6 w-6 text-white" aria-hidden="true" /></span>
            <span className="min-w-0">
              <span className="block font-semibold text-white">Get restock alerts</span>
              <span className="block text-[13px] text-muted">Join @{telegram.channel} on Telegram</span>
            </span>
          </a>
        )}
      </div>
    </>
  );
}
