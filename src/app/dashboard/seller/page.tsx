import Link from 'next/link';
import { AlertTriangle, ArrowRight, CalendarCheck, Clock, Landmark, Package, Store, TrendingUp, Users, Wallet } from 'lucide-react';
import type { DepositStatus, EarningStatus, WithdrawalStatus } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { formatDate, naira } from '@/lib/format';
import { getSellerConfig, sellerActive } from '@/lib/seller';
import { site, whatsappLink } from '@/lib/site';
import CopyButton from '@/components/CopyButton';
import ActionForm from '@/components/ActionForm';
import ModeSwitch from '@/components/ModeSwitch';
import { sellerStats } from '@/lib/sellerStats';
import { listBanks, paystackEnabled } from '@/lib/paystack';
import { PlatformTile } from '@/components/PlatformIcon';
import Stars from '@/components/Stars';
import { becomeSeller, requestWithdrawal, savePayoutDetails, saveShopSettings, submitSellerPayment } from '@/app/actions/seller';
import { SITE_URL } from '@/lib/site';
import { SHOP_THEMES, shopTheme } from '@/lib/shopTheme';
import PushToggle from '@/components/PushToggle';
import { getVapid } from '@/lib/push';

export const metadata = { title: 'Seller hub' };
export const dynamic = 'force-dynamic';

const PAY_BADGE: Record<DepositStatus, [string, string]> = {
  PENDING: ['bg-[#3D2E0A] text-warn', 'Being checked'],
  APPROVED: ['bg-[#0F3B2C] text-success', 'Approved'],
  REJECTED: ['bg-[#3A1520] text-danger', 'Rejected'],
};
const EARN_BADGE: Record<EarningStatus, [string, string]> = {
  PENDING: ['bg-[#3D2E0A] text-warn', 'Waiting for approval'],
  APPROVED: ['bg-[#0F3B2C] text-success', 'Approved'],
  REVERSED: ['bg-[#3A1520] text-danger', 'Not paid (refunded)'],
};
const WD_BADGE: Record<WithdrawalStatus, [string, string]> = {
  PENDING: ['bg-[#3D2E0A] text-warn', 'Processing'],
  PAID: ['bg-[#0F3B2C] text-success', 'Paid'],
  REJECTED: ['bg-[#3A1520] text-danger', 'Rejected'],
};

const day = (d: Date) => d.toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric' });

export default async function SellerHubPage() {
  const user = await requireUser();
  const cfg = await getSellerConfig();

  if (user.accountType !== 'SELLER') {
    return (
      <>
        <h1 className="font-display text-3xl font-bold text-white">Sell on {site.shortName}</h1>
        <section className="card max-w-xl p-6">
          <Store className="h-8 w-8 text-accent-text" aria-hidden="true" />
          <p className="mt-3 text-soft">
            List your own products, and get paid when customers buy them. The seller plan is {naira(cfg.monthlyFee * 100)} a month, and we keep {cfg.commission}% of each sale.
          </p>
          <div className="mt-5">
            <ActionForm action={becomeSeller} submit="Become a seller" pendingText="Switching…" buttonClass="btn btn-primary" />
          </div>
        </section>
      </>
    );
  }

  const active = sellerActive(user);
  const split = paystackEnabled();
  const bankList = split ? await listBanks().catch(() => []) : [];
  const modeSwitch = <ModeSwitch isSeller mode="seller" />;
  const [stats, banks, payments, earnings, pendingSum, withdrawals, listingCount] = await Promise.all([
    sellerStats(user.id),
    prisma.bankAccount.findMany({ where: { active: true }, orderBy: { createdAt: 'asc' } }),
    prisma.sellerSubscription.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { id: true, amount: true, status: true, reviewNote: true, createdAt: true },
    }),
    prisma.sellerEarning.findMany({
      where: { sellerId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { listing: { select: { title: true } } },
    }),
    prisma.sellerEarning.aggregate({ where: { sellerId: user.id, status: 'PENDING' }, _sum: { amount: true } }),
    prisma.withdrawal.findMany({ where: { sellerId: user.id }, orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.listing.count({ where: { sellerId: user.id } }),
  ]);
  const waiting = payments.find((p) => p.status === 'PENDING');
  const lastRejected = payments[0]?.status === 'REJECTED' ? payments[0] : null;
  const daysLeft = user.sellerUntil ? Math.ceil((user.sellerUntil.getTime() - Date.now()) / 86_400_000) : 0;
  const showPay = !waiting && (!active || daysLeft <= 7);
  const maxDay = Math.max(1, ...stats.days.map((d) => d.gross));
  const ORDER_BADGE: Record<string, [string, string]> = {
    ESCROW: ['bg-[#3D2E0A] text-warn', 'Customer checking'],
    COMPLETED: ['bg-[#0F3B2C] text-success', 'Completed'],
    DISPUTED: ['bg-[#3A1520] text-danger', 'Problem reported'],
    REFUNDED: ['bg-line text-soft', 'Refunded'],
  };

  const pushKey = await getVapid().then((v) => v.publicKey).catch(() => null);

  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Seller hub</h1>
        <p className="mt-1 text-muted">Your shop plan, earnings and withdrawals.</p>
      </div>
      {modeSwitch}

      {/* ── Phone notifications for new sales ── */}
      {pushKey && <PushToggle publicKey={pushKey} what="every time you make a sale, like “💰 New sale: ₦5,500”" />}

      {/* ── Automatic payouts prompt ── */}
      {split && !user.paystackSubaccount && (
        <a href="#bank" className="theme-fixed flex flex-wrap items-center gap-4 rounded-3xl border border-success/50 bg-gradient-to-r from-[#0B3B2A] to-[#11543B] p-5 text-white shadow-lg transition hover:brightness-110">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-2xl" aria-hidden="true">🏦</span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-bold">Turn on automatic payouts</span>
            <span className="block text-sm text-white/85">Add your bank once. When customers pay for your products, your money goes straight to your bank with no withdrawals and no waiting.</span>
          </span>
          <span className="btn bg-white text-[#0B3B2A]">Add my bank <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
        </a>
      )}
      {split && user.paystackSubaccount && (
        <p className="flex items-center gap-2 rounded-2xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">
          <span aria-hidden="true">🟢</span> Automatic payouts are on. Paystack sales go straight to your bank.
        </p>
      )}

      {/* ── Shop link ── */}
      <section aria-labelledby="shop" className="card overflow-hidden">
        <div className="theme-fixed flex flex-wrap items-center gap-4 p-5 text-white" style={{ background: `linear-gradient(135deg, ${shopTheme(user.shopColor).from}, ${shopTheme(user.shopColor).via} 55%, ${shopTheme(user.shopColor).to})` }}>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white font-display text-2xl font-bold text-[#3A22B8]">{(user.shopName || user.name).slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <h2 id="shop" className="truncate font-display text-xl font-bold">{user.shopName || 'Your shop page'}</h2>
            <p className="text-sm text-white/80">Your shop page</p>
          </div>
          {user.shopSlug && <a href={`/shop/${user.shopSlug}`} target="_blank" rel="noopener noreferrer" className="btn bg-white hover:bg-white/90" style={{ color: shopTheme(user.shopColor).ink }}>View my shop</a>}
        </div>
        <div className="space-y-4 p-5">
          {user.shopSlug ? (
            <div>
              <p className="label">Your shop link: send it to your customers</p>
              <div className="flex items-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5">
                <code className="min-w-0 flex-1 truncate text-sm text-soft">{SITE_URL}/shop/{user.shopSlug}</code>
                <CopyButton value={`${SITE_URL}/shop/${user.shopSlug}`} label="Shop link" />
              </div>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Shop my products: ${SITE_URL}/shop/${user.shopSlug}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn mt-2 bg-whatsapp text-white hover:brightness-110"
              >
                Share on WhatsApp
              </a>
              {!active && <p className="mt-2 text-sm text-warn">Your products show on your shop page while your plan is active.</p>}
            </div>
          ) : (
            <p className="text-sm text-muted">Pick a shop name to get your own link, like deedeesmarketplace.org/shop/blessing-gadgets. Customers who sign up from it are also counted as your referrals.</p>
          )}
          <ActionForm action={saveShopSettings} submit={user.shopSlug ? 'Save shop' : 'Create my shop link'} buttonClass="btn btn-primary w-full sm:w-auto">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="shopName" className="label">Shop name</label>
                <input id="shopName" name="shopName" required maxLength={40} defaultValue={user.shopName ?? ''} placeholder="e.g. Blessing Gadgets" className="input" />
              </div>
              <div>
                <label htmlFor="shopSlug" className="label">Link (optional)</label>
                <div className="flex items-center rounded-xl border border-line2 bg-panel2 pl-3 text-sm text-muted focus-within:border-accent">
                  <span className="shrink-0">/shop/</span>
                  <input id="shopSlug" name="shopSlug" maxLength={40} defaultValue={user.shopSlug ?? ''} placeholder="blessing-gadgets" className="min-w-0 flex-1 bg-transparent py-3 pr-3 text-white focus:outline-none" />
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="shopBio" className="label">About your shop (optional)</label>
              <input id="shopBio" name="shopBio" maxLength={200} defaultValue={user.shopBio ?? ''} placeholder="e.g. Aged Facebook and Instagram accounts, fast replies" className="input" />
            </div>
            <fieldset>
              <legend className="label">Shop colour</legend>
              <div className="flex flex-wrap gap-2">
                {Object.entries(SHOP_THEMES).map(([id, t]) => (
                  <label key={id} className="cursor-pointer">
                    <input type="radio" name="shopColor" value={id} defaultChecked={(user.shopColor ?? 'violet') === id} className="peer sr-only" />
                    <span className="flex items-center gap-2 rounded-full border border-line2 bg-panel2 py-1.5 pl-1.5 pr-3 text-sm font-semibold text-soft transition peer-checked:border-white peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                      <span className="theme-fixed h-6 w-6 rounded-full" style={{ background: `linear-gradient(135deg, ${t.via}, ${t.to})` }} aria-hidden="true" />
                      {t.label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex items-start gap-3 rounded-xl border border-line bg-panel2 p-3 text-sm">
              <input type="checkbox" name="shopShowPhoto" defaultChecked={user.shopShowPhoto} className="mt-0.5 h-5 w-5 accent-[#6246EA]" />
              <span>
                <span className="block font-semibold text-white">Use my profile photo as my shop logo</span>
                <span className="text-muted">{user.avatarAt ? 'Anyone who opens your shop will see it.' : 'Add a profile photo first (tap your picture at the top), or we show your first letter.'}</span>
              </span>
            </label>
          </ActionForm>
        </div>
      </section>

      {/* ── Plan status ── */}
      <section aria-labelledby="plan" className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${active ? 'bg-[#0F3B2C] text-success' : 'bg-[#3D2E0A] text-warn'}`}>
              {active ? <CalendarCheck className="h-5 w-5" aria-hidden="true" /> : <Clock className="h-5 w-5" aria-hidden="true" />}
            </span>
            <div>
              <h2 id="plan" className="text-lg font-semibold text-white">{active ? 'Your shop is open' : waiting ? 'Payment being checked' : 'Your shop is not open yet'}</h2>
              <p className="text-sm text-muted">
                {active
                  ? `Plan active until ${day(user.sellerUntil!)} (${daysLeft} day${daysLeft === 1 ? '' : 's'} left).`
                  : waiting
                    ? 'We’re confirming your payment. Your shop opens as soon as it’s approved.'
                    : `Pay ${naira(cfg.monthlyFee * 100)} for 30 days to start listing products.`}
              </p>
            </div>
          </div>
          {active && (
            <Link href="/dashboard/seller/listings" className="btn btn-primary">
              My listings ({listingCount}) <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {lastRejected && !waiting && (
          <p role="alert" className="alert-error mt-4">Your last payment was rejected: {lastRejected.reviewNote}</p>
        )}
      </section>

      {/* ── Pay monthly plan ── */}
      {showPay && (
        <section aria-labelledby="pay" className="card p-6">
          <h2 id="pay" className="text-lg font-semibold text-white">{active ? 'Renew your plan' : 'Pay your monthly plan'}: {naira(cfg.monthlyFee * 100)}</h2>
          <p className="mt-1 text-sm text-muted">
            Transfer exactly {naira(cfg.monthlyFee * 100)} to one of these accounts. Put <strong className="text-white">{user.referralCode}</strong> in the narration, then upload your receipt.
          </p>
          {banks.length ? (
            <>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {banks.map((b) => (
                  <div key={b.id} className="rounded-2xl border border-line2 bg-panel2 p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-accent-text"><Landmark className="h-4 w-4" aria-hidden="true" /> {b.bankName}</div>
                    <div className="mt-3 flex items-center gap-2">
                      <span className="font-mono text-2xl font-bold tracking-wider text-white">{b.accountNumber}</span>
                      <CopyButton value={b.accountNumber} label={`${b.bankName} account number`} />
                    </div>
                    <div className="mt-1 text-[15px] text-soft">{b.accountName}</div>
                  </div>
                ))}
              </div>
              <div className="mt-6 max-w-lg">
                <ActionForm action={submitSellerPayment} compress="proof" resetOnOk submit="Submit payment" pendingText="Uploading…">
                  <div>
                    <label htmlFor="sp-bank" className="label">Account you paid into</label>
                    <select id="sp-bank" name="bankAccountId" className="input" defaultValue={banks[0]?.id}>
                      {banks.map((b) => <option key={b.id} value={b.id}>{b.bankName} · {b.accountNumber}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sp-name" className="label">Name on the account you paid from</label>
                    <input id="sp-name" name="senderName" required defaultValue={user.name} className="input" />
                  </div>
                  <div>
                    <label htmlFor="sp-proof" className="label">Receipt screenshot</label>
                    <input id="sp-proof" name="proof" type="file" accept="image/*" required className="input py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-line file:px-3 file:py-1.5 file:text-soft" />
                  </div>
                </ActionForm>
              </div>
            </>
          ) : (
            <p className="mt-4 text-muted">
              Bank details are being updated. Please{' '}
              <a href={whatsappLink('Hi, I want to pay for the seller plan. Which account should I pay into?')} className="font-semibold text-accent-text">message us on WhatsApp</a>.
            </p>
          )}
        </section>
      )}

      {/* ── Performance ── */}
      <section aria-labelledby="perf" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="perf" className="flex items-center gap-2 text-lg font-semibold text-white"><TrendingUp className="h-5 w-5 text-accent-text" aria-hidden="true" /> Your shop at a glance</h2>
          <Link href="/dashboard/seller/customers" className="btn btn-ghost btn-sm"><Users className="h-4 w-4" aria-hidden="true" /> My customers ({stats.customers})</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Sales today', value: naira(stats.today.gross), sub: `${stats.today.count} order${stats.today.count === 1 ? '' : 's'}` },
            { label: 'Last 7 days', value: naira(stats.week.gross), sub: `${stats.week.count} order${stats.week.count === 1 ? '' : 's'}` },
            { label: 'Last 30 days', value: naira(stats.month.gross), sub: `${stats.month.count} order${stats.month.count === 1 ? '' : 's'}` },
            { label: 'Total earned', value: naira(stats.earnedTotal), sub: 'Approved, all time' },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-line bg-gradient-to-br from-panel to-panel2 p-4">
              <div className="text-[13px] text-muted">{k.label}</div>
              <div className="mt-1 truncate font-display text-2xl font-bold text-white">{k.value}</div>
              <div className="text-[12px] text-muted">{k.sub}</div>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          {/* 14-day chart */}
          <div className="card min-w-0 p-5">
            <div className="flex items-baseline justify-between"><h3 className="font-semibold text-white">Sales, last 14 days</h3><span className="text-[13px] text-muted">{naira(stats.days.reduce((a, d) => a + d.gross, 0))}</span></div>
            <div className="mt-4 flex h-36 items-end gap-1.5" role="img" aria-label={`Daily sales for the last 14 days: ${stats.days.map((d) => `${d.label} ${naira(d.gross)}`).join(', ')}`}>
              {stats.days.map((d, i) => (
                <div key={d.label} className="flex h-full flex-1 flex-col justify-end" title={`${d.label}: ${naira(d.gross)} (${d.count})`}>
                  <div className={`w-full rounded-t-md ${i === 13 ? 'bg-accent' : d.gross ? 'bg-accent/50' : 'bg-line'}`} style={{ height: `${Math.max(4, (d.gross / maxDay) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-muted"><span>{stats.days[0]!.label}</span><span>Today</span></div>
          </div>

          {/* Shop health */}
          <div className="card grid grid-cols-2 gap-3 p-5">
            <div className="rounded-xl bg-panel2 p-3"><Users className="h-5 w-5 text-accent-text" aria-hidden="true" /><div className="mt-1 font-display text-xl font-bold text-white">{stats.customers}</div><div className="text-[12px] text-muted">Customers · {stats.repeatCustomers} came back</div></div>
            <div className="rounded-xl bg-panel2 p-3"><Package className="h-5 w-5 text-accent-text" aria-hidden="true" /><div className="mt-1 font-display text-xl font-bold text-white">{stats.productsLive}</div><div className="text-[12px] text-muted">Products live · {stats.stockTotal} in stock</div></div>
            <div className="col-span-2 rounded-xl bg-panel2 p-3">
              <div className="text-[12px] text-muted">Customer rating</div>
              {stats.rating.count ? (
                <div className="mt-1 flex items-center gap-2"><Stars value={stats.rating.avg} /><span className="font-semibold text-white">{stats.rating.avg.toFixed(1)}</span><span className="text-[12px] text-muted">from {stats.rating.count} review{stats.rating.count === 1 ? '' : 's'}</span></div>
              ) : (
                <div className="mt-1 text-sm text-soft">No reviews yet</div>
              )}
            </div>
          </div>
        </div>

        {stats.lowStock.length > 0 && (
          <div className="rounded-2xl border border-warn/40 bg-[#3D2E0A]/40 p-4">
            <p className="flex items-center gap-2 font-semibold text-warn"><AlertTriangle className="h-4 w-4" aria-hidden="true" /> Running low: restock so you don’t miss sales</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {stats.lowStock.slice(0, 6).map((l) => (
                <li key={l.id}><Link href="/dashboard/seller/listings" className="inline-flex items-center gap-2 rounded-full border border-line2 bg-panel px-3 py-1.5 text-sm text-soft hover:border-accent"><span className="max-w-[180px] truncate">{l.title}</span><span className={`font-bold ${l._count.credentials ? 'text-warn' : 'text-danger'}`}>{l._count.credentials ? `${l._count.credentials} left` : 'Sold out'}</span></Link></li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card min-w-0 p-5">
            <h3 className="font-semibold text-white">Recent orders</h3>
            {stats.recent.length ? (
              <ul className="mt-3 space-y-2">
                {stats.recent.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel2 p-2.5">
                    <PlatformTile platform={o.platform} size={36} />
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-white">{o.title}</div><div className="text-[12px] text-muted">{o.customer} · {formatDate(o.at)}</div></div>
                    <div className="text-right"><div className="text-sm font-semibold text-white">{naira(o.amount)}</div><span className={`badge ${ORDER_BADGE[o.status]?.[0] ?? ''}`}>{ORDER_BADGE[o.status]?.[1] ?? o.status}</span></div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">No orders in the last 30 days. Share your shop link to get your first sale!</p>
            )}
          </div>
          <div className="card min-w-0 p-5">
            <h3 className="font-semibold text-white">Best sellers (30 days)</h3>
            {stats.top.length ? (
              <ol className="mt-3 space-y-2">
                {stats.top.map((t, i) => (
                  <li key={t.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel2 p-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 font-bold text-accent-text">{i + 1}</span>
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-white">{t.title}</div><div className="text-[12px] text-muted">{t.count} sold</div></div>
                    <div className="text-sm font-semibold text-white">{naira(t.gross)}</div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-muted">Your best-selling products will show here.</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Earnings ── */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-6">
          <Wallet className="h-6 w-6 text-accent-text" aria-hidden="true" />
          <div className="mt-3 font-display text-3xl font-bold text-white">{naira(user.sellerBalance)}</div>
          <div className="text-sm text-muted">Available to withdraw</div>
        </div>
        <div className="card p-6">
          <Clock className="h-6 w-6 text-accent-text" aria-hidden="true" />
          <div className="mt-3 font-display text-3xl font-bold text-white">{naira(pendingSum._sum.amount ?? 0)}</div>
          <div className="text-sm text-muted">Waiting for approval</div>
        </div>
        <div className="card p-6">
          <Store className="h-6 w-6 text-accent-text" aria-hidden="true" />
          <div className="mt-3 font-display text-3xl font-bold text-white">{cfg.commission}%</div>
          <div className="text-sm text-muted">Our fee per sale</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-5">
        <section aria-labelledby="withdraw" className="card min-w-0 flex-[1_1_300px] p-6">
          <h2 id="withdraw" className="mb-1 text-lg font-semibold text-white">Withdraw</h2>
          <p className="mb-4 text-sm text-muted">Minimum {naira(cfg.minWithdrawal * 100)}. Paid to your bank account.</p>
          <ActionForm action={requestWithdrawal} resetOnOk submit="Request withdrawal" pendingText="Requesting…">
            <div>
              <label htmlFor="wd-amount" className="label">Amount (₦)</label>
              <input id="wd-amount" name="amount" type="number" min={cfg.minWithdrawal} step={1} required className="input" placeholder={String(Math.floor(user.sellerBalance / 100))} />
            </div>
          </ActionForm>
        </section>
        <section aria-labelledby="bank" className="card min-w-0 flex-[1_1_300px] p-6">
          <h2 id="bank" className="mb-1 text-lg font-semibold text-white">Your bank details</h2>
          {split ? (
            <>
              <p className="mb-4 text-sm text-muted">Customers pay for your products by card or transfer, and <strong className="text-white">your share goes straight to this account</strong> automatically. We keep {cfg.commission}%.</p>
              {user.paystackSubaccount && user.payoutAccountName && (
                <p className="mb-4 rounded-xl border border-success/40 bg-[#0F3B2C]/50 p-3 text-sm text-success">✓ Automatic payouts on: {user.payoutAccountName}, {user.payoutBank} ({user.payoutAccountNumber})</p>
              )}
              <ActionForm action={savePayoutDetails} submit={user.paystackSubaccount ? 'Update bank' : 'Turn on automatic payouts'} pendingText="Checking your account…" buttonClass="btn btn-primary w-full">
                <div>
                  <label htmlFor="pbc" className="label">Bank</label>
                  <select id="pbc" name="payoutBankCode" required defaultValue={user.payoutBankCode ?? ''} className="input">
                    <option value="" disabled>Choose your bank</option>
                    {bankList.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="pnum" className="label">Account number</label>
                  <input id="pnum" name="payoutAccountNumber" required inputMode="numeric" pattern="\d{10}" maxLength={10} defaultValue={user.payoutAccountNumber ?? ''} className="input font-mono" />
                </div>
                <p className="text-[13px] text-muted">We check the account name with your bank. It must be your own account.</p>
              </ActionForm>
            </>
          ) : (
            <ActionForm action={savePayoutDetails} submit="Save bank details" buttonClass="btn btn-ghost w-full">
              <div>
                <label htmlFor="pb" className="label">Bank</label>
                <input id="pb" name="payoutBank" required defaultValue={user.payoutBank ?? ''} placeholder="e.g. Opay" className="input" />
              </div>
              <div>
                <label htmlFor="pan" className="label">Account name</label>
                <input id="pan" name="payoutAccountName" required defaultValue={user.payoutAccountName ?? ''} className="input" />
              </div>
              <div>
                <label htmlFor="pnum" className="label">Account number</label>
                <input id="pnum" name="payoutAccountNumber" required inputMode="numeric" pattern="\d{10}" maxLength={10} defaultValue={user.payoutAccountNumber ?? ''} className="input font-mono" />
              </div>
            </ActionForm>
          )}
        </section>
      </div>

      <section aria-labelledby="sales" className="card p-6">
        <h2 id="sales" className="mb-1 text-lg font-semibold text-white">Your sales</h2>
        <p className="mb-4 text-sm text-muted">When a customer buys your product, we check it and approve your money. Approved money can be withdrawn.</p>
        {earnings.length ? (
          <div className="table-wrap">
            <table className="data-table min-w-[640px]">
              <thead><tr><th scope="col">Sale</th><th scope="col">Price</th><th scope="col">Our fee</th><th scope="col">You get</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {earnings.map((e) => (
                  <tr key={e.id}>
                    <td><div className="font-medium text-white">{e.listing.title}</div><div className="text-[13px] text-muted">{formatDate(e.createdAt)}</div></td>
                    <td>{naira(e.gross)}</td>
                    <td className="text-muted">{naira(e.commission)}</td>
                    <td className="font-semibold text-white">{naira(e.amount)}</td>
                    <td>{e.direct && e.status === 'APPROVED' ? <span className="badge bg-[#0F3B2C] text-success">Paid to your bank</span> : <span className={`badge ${EARN_BADGE[e.status][0]}`}>{EARN_BADGE[e.status][1]}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-muted">No sales yet.</p>
        )}
      </section>

      {(withdrawals.length > 0 || payments.length > 0) && (
        <div className="flex flex-wrap gap-5">
          {withdrawals.length > 0 && (
            <section aria-labelledby="wds" className="card min-w-0 flex-[1_1_300px] p-6">
              <h2 id="wds" className="mb-4 text-lg font-semibold text-white">Withdrawals</h2>
              <ul className="space-y-3">
                {withdrawals.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                    <div><div className="font-semibold text-white">{naira(w.amount)}</div><div className="text-[13px] text-muted">{formatDate(w.createdAt)}{w.reviewNote ? ` · ${w.reviewNote}` : ''}</div></div>
                    <span className={`badge ${WD_BADGE[w.status][0]}`}>{WD_BADGE[w.status][1]}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {payments.length > 0 && (
            <section aria-labelledby="plans" className="card min-w-0 flex-[1_1_300px] p-6">
              <h2 id="plans" className="mb-4 text-lg font-semibold text-white">Plan payments</h2>
              <ul className="space-y-3">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                    <div><div className="font-semibold text-white">{naira(p.amount)}</div><div className="text-[13px] text-muted">{formatDate(p.createdAt)}</div></div>
                    <span className={`badge ${PAY_BADGE[p.status][0]}`}>{PAY_BADGE[p.status][1]}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <p className="text-sm text-muted">
        Questions? <a href={whatsappLink('Hi, I have a question about selling on DeeDee’s Marketplace')} className="font-semibold text-accent-text">WhatsApp {site.whatsappDisplay}</a>
      </p>
    </>
  );
}
