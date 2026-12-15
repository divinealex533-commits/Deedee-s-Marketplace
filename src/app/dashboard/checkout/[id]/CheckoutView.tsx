import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Clock, CreditCard, Hourglass, Landmark, Lock, ShieldCheck, Wallet, XCircle, Zap } from 'lucide-react';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/crypto';
import { loginLine } from '@/lib/loginLine';
import LoginBox from '@/components/LoginBox';
import LoginGuide from '@/components/LoginGuide';
import { requireUser } from '@/lib/auth';
import { canResendReceipt, confirmPaystackPayment, expireCheckouts, PAY_WINDOW_MINUTES, splitInfo } from '@/lib/checkout';
import PaystackPay from './PaystackPay';
import { formatDate, naira } from '@/lib/format';
import { site, supportLink } from '@/lib/site';
import CopyButton from '@/components/CopyButton';
import SubmitButton from '@/components/SubmitButton';
import { PlatformTile } from '@/components/PlatformIcon';
import { cancelMyCheckout } from '@/app/actions/checkout';
import OrderCard from '@/app/dashboard/OrderCard';
import Countdown from './Countdown';
import ProofForm from './ProofForm';
import WalletPay from './WalletPay';
import { SupportBox, TrustBadges } from '@/components/SupportBox';

const STEPS = ['Pay', 'Upload receipt', 'Get your logins'];

export type CheckoutLinks = { orders: string; buyAgain: (listingId: string) => string };
/** A seller's shop website: its name and colours, for the shop-branded checkout layout. */
export type CheckoutBrand = { name: string; from: string; via: string; to: string; ink: string; verified: boolean };

/** The checkout page body. Used by the dashboard and by sellers' shop websites (with their own links). */
export default async function CheckoutView({ id, sp, links, brand }: { id: string; sp: { paid?: string; payerror?: string }; links: CheckoutLinks; brand?: CheckoutBrand }) {
  const user = await requireUser();
  // Paid on Paystack but the page didn't come back? Check with Paystack before showing the checkout
  const pending = await prisma.checkout.findFirst({ where: { id, userId: user.id, paystackRef: { not: null }, status: { not: 'COMPLETED' } }, select: { paystackRef: true } });
  if (pending?.paystackRef) await confirmPaystackPayment(pending.paystackRef).catch(() => null);
  await expireCheckouts().catch(() => 0);

  const c = await prisma.checkout.findFirst({
    where: { id, userId: user.id },
    include: {
      listing: { select: { id: true, title: true, platform: true } },
      orders: { include: { listing: { select: { id: true, title: true, platform: true } }, credential: { select: { login: true, secretEnc: true } } }, orderBy: { createdAt: 'asc' } },
    },
  });
  if (!c) notFound();

  const split = await splitInfo(c.listingId);
  const lateReceipt = !split && canResendReceipt(c);
  const banks = c.status === 'AWAITING_PAYMENT' || lateReceipt ? await prisma.bankAccount.findMany({ where: { active: true }, orderBy: { createdAt: 'asc' } }) : [];
  const reviews = c.status === 'COMPLETED'
    ? new Map((await prisma.review.findMany({ where: { userId: user.id, listingId: c.listingId }, select: { listingId: true, rating: true, comment: true } })).map((r) => [r.listingId, r]))
    : new Map();
  const lines = c.status === 'COMPLETED'
    ? c.orders.filter((o) => o.status !== 'REFUNDED').map((o) => {
        try {
          return loginLine(o.credential.login, decryptSecret(o.credential.secretEnc));
        } catch {
          return o.credential.login;
        }
      })
    : [];
  const step = c.status === 'AWAITING_PAYMENT' ? 1 : c.status === 'UNDER_REVIEW' ? 2 : c.status === 'COMPLETED' ? 3 : 0;

  const body = (
    <>
      {/* ── 1a. Seller product: pay on Paystack (split) ── */}
      {c.status === 'AWAITING_PAYMENT' && split && !brand && (
        <section aria-labelledby="pay" className="card mx-auto w-full max-w-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pay" className="text-lg font-semibold text-white">Pay {naira(c.amount)} securely</h2>
            <Countdown until={c.expiresAt.toISOString()} />
          </div>
          <p className="mt-1 text-sm text-muted">Card, bank transfer or USSD on Paystack. Your logins appear here the moment you pay.</p>
          <div className="mt-5"><PaystackPay checkoutId={c.id} label={`Pay ${naira(c.amount)} with Paystack`} /></div>
          {user.balance >= c.amount ? (
            <div className="mt-4 border-t border-line pt-4">
              <p className="mb-2 text-sm text-muted">Or pay from your wallet ({naira(user.balance)}):</p>
              <WalletPay checkoutId={c.id} label={`Pay ${naira(c.amount)} from wallet`} />
            </div>
          ) : user.balance > 0 ? (
            <p className="mt-3 text-center text-[13px] text-muted">Your wallet has {naira(user.balance)}, which isn’t enough for this order.</p>
          ) : null}
          <p className="mt-3 text-center text-[13px] text-muted">Payments are processed by Paystack. This item is sold by a seller on DeeDee’s and protected by our refund policy.</p>
          <form action={cancelMyCheckout} className="mt-4 text-center">
            <input type="hidden" name="checkoutId" value={c.id} />
            <SubmitButton className="text-sm text-muted underline-offset-4 hover:text-danger hover:underline" pendingText="Cancelling…">Cancel this checkout</SubmitButton>
          </form>
        </section>
      )}

      {/* ── 1b. Shop website: choose how to pay ── */}
      {c.status === 'AWAITING_PAYMENT' && split && brand && (
        <section aria-labelledby="pay" className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pay" className="font-display text-xl font-bold text-white">Choose how to pay</h2>
            <Countdown until={c.expiresAt.toISOString()} />
          </div>
          <p className="mt-1 text-sm text-muted">Your items are reserved for you. Pay before the timer ends and your logins show instantly.</p>

          <div className="mt-5 rounded-2xl border-2 p-4 sm:p-5" style={{ borderColor: brand.to, background: `${brand.to}14` }}>
            <div className="flex items-start gap-3">
              <span className="theme-fixed flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: brand.to }}>
                <CreditCard className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-white">
                  Card, bank transfer or USSD
                  <span className="rounded-full bg-[#22C55E]/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#22C55E]">Recommended</span>
                </p>
                <p className="text-sm text-muted">Secured by Paystack · delivered the moment you pay</p>
              </div>
            </div>
            <div className="mt-4"><PaystackPay checkoutId={c.id} label={`Pay ${naira(c.amount)} now`} /></div>
            <ul className="mt-3 flex flex-wrap justify-center gap-1.5 text-[11px] font-semibold text-soft" aria-label="Accepted">
              {['Visa', 'Mastercard', 'Verve', 'Bank transfer', 'USSD'].map((m) => (
                <li key={m} className="rounded-md border border-line2 bg-panel2 px-2 py-1">{m}</li>
              ))}
            </ul>
          </div>

          <div className="mt-4 rounded-2xl border border-line2 bg-panel2/60 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-line text-soft"><Wallet className="h-5 w-5" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-white">Pay from wallet</p>
                <p className="text-sm text-muted">Balance: <span className="font-semibold text-white">{naira(user.balance)}</span></p>
              </div>
            </div>
            <div className="mt-3">
              {user.balance >= c.amount ? (
                <WalletPay checkoutId={c.id} label={`Pay ${naira(c.amount)} from wallet`} />
              ) : (
                <p className="text-sm text-muted">
                  You need {naira(c.amount - user.balance)} more.{' '}
                  <Link href="/dashboard/wallet" className="font-semibold underline-offset-2 hover:underline" style={{ color: brand.to }}>Top up wallet</Link>
                </p>
              )}
            </div>
          </div>

          <form action={cancelMyCheckout} className="mt-5 text-center">
            <input type="hidden" name="checkoutId" value={c.id} />
            <SubmitButton className="text-sm text-muted underline-offset-4 hover:text-danger hover:underline" pendingText="Cancelling…">Cancel this order</SubmitButton>
          </form>
        </section>
      )}

      {/* ── 1. Awaiting payment ── */}
      {c.status === 'AWAITING_PAYMENT' && !split && (
        <div className="flex flex-wrap gap-5">
          <section aria-labelledby="pay" className="card min-w-0 flex-[1_1_360px] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="pay" className="text-lg font-semibold text-white">1. Transfer {naira(c.amount)}</h2>
              <Countdown until={c.expiresAt.toISOString()} />
            </div>
            <p className="mt-1 text-sm text-muted">Your items are reserved for {PAY_WINDOW_MINUTES} minutes. Pay the exact amount to:</p>

            {banks.length ? (
              <div className="mt-4 space-y-3">
                {banks.map((b) => (
                  <div key={b.id} className="rounded-2xl border border-line2 bg-panel2 p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-accent-text"><Landmark className="h-4 w-4" aria-hidden="true" /> {b.bankName}</div>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="font-mono text-2xl font-bold tracking-wider text-white">{b.accountNumber}</span>
                      <CopyButton value={b.accountNumber} label={`${b.bankName} account number`} />
                    </div>
                    <div className="text-[15px] text-soft">{b.accountName}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="alert-error mt-4">
                Payment details are being updated. Message us on <a href={supportLink(`Hi, I want to pay for checkout ${c.reference}`)} className="underline">Telegram (@{site.telegram})</a>.
              </p>
            )}

            <dl className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-ink/60 p-4 text-sm">
              <dt className="text-muted">Amount</dt>
              <dd className="font-mono font-semibold text-white">{naira(c.amount)}</dd>
              <CopyButton value={String(c.amount / 100)} label="Amount" />
              <dt className="text-muted">Narration</dt>
              <dd className="font-mono font-semibold text-white">{c.reference}</dd>
              <CopyButton value={c.reference} label="Reference" />
            </dl>
            <p className="mt-2 text-[13px] text-muted">Put <strong className="text-white">{c.reference}</strong> in the transfer description so we can match your payment quickly.</p>

            {user.balance >= c.amount && (
              <div className="mt-5 border-t border-line pt-5">
                <p className="mb-2 text-sm text-muted">Or pay instantly from your wallet ({naira(user.balance)}):</p>
                <WalletPay checkoutId={c.id} label={`Pay ${naira(c.amount)} from wallet`} />
              </div>
            )}
          </section>

          <section aria-labelledby="upload" className="card min-w-0 flex-[1_1_360px] p-6">
            <h2 id="upload" className="mb-4 text-lg font-semibold text-white">2. Upload your receipt</h2>
            <ProofForm checkoutId={c.id} banks={banks.map((b) => ({ id: b.id, label: `${b.bankName} · ${b.accountNumber}` }))} defaultName={user.name} />
            <form action={cancelMyCheckout} className="mt-4 text-center">
              <input type="hidden" name="checkoutId" value={c.id} />
              <SubmitButton className="text-sm text-muted underline-offset-4 hover:text-danger hover:underline" pendingText="Cancelling…">Cancel this checkout</SubmitButton>
            </form>
          </section>
        </div>
      )}

      {/* ── 2. Under review ── */}
      {c.status === 'UNDER_REVIEW' && (
        <section className="card flex flex-wrap items-center gap-6 p-6 sm:p-8">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#3D2E0A] text-warn"><Hourglass className="h-8 w-8 animate-pulse" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-bold text-white">Payment under review</h2>
            <p className="mt-1 text-muted">
              We received your receipt {c.paidAt ? formatDate(c.paidAt) : ''}. Your {c.quantity} login{c.quantity === 1 ? '' : 's'} will appear here and in My orders as soon as we confirm it, usually within minutes.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-sm">
              <a href={`/api/checkouts/${c.id}/proof`} target="_blank" className="font-medium text-accent-text">View my receipt</a>
              <a href={supportLink(`Hi, I paid for checkout ${c.reference} (${naira(c.amount)})`)} target="_blank" rel="noopener noreferrer" className="font-medium text-accent-text">Taking long? Message us on Telegram</a>
            </div>
          </div>
        </section>
      )}

      {/* ── 3. Completed ── */}
      {c.status === 'COMPLETED' && (
        <>
          <section className="flex items-center gap-4 rounded-2xl border border-success/30 bg-[#0F3B2C]/60 p-5">
            <CheckCircle2 className="h-8 w-8 shrink-0 text-success" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-white">Payment confirmed: your logins are ready</h2>
              <p className="text-sm text-success">Copy them below or download them as a .txt file. They’re also saved in My orders.</p>
            </div>
          </section>
          {lines.length > 0 && <LoginBox items={lines} filename={`${c.reference}-logins`} />}
          {lines.length > 0 && <LoginGuide items={lines} platform={`${c.listing.platform} ${c.listing.title}`} />}
          <div className="space-y-3">
            {c.orders.map((o) => (
              <OrderCard
                key={o.id}
                id={o.id}
                listingId={o.listing.id}
                review={reviews.get(o.listing.id) ?? null}
                title={o.listing.title}
                platform={o.listing.platform}
                amount={naira(o.amount)}
                date={formatDate(o.createdAt)}
                status={o.status}
                hideLogin
              />
            ))}
          </div>
        </>
      )}

      {/* ── Ended ── */}
      {(c.status === 'REJECTED' || c.status === 'EXPIRED' || c.status === 'CANCELLED') && (
        <section className="card flex flex-wrap items-center gap-6 p-6 sm:p-8">
          <span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${c.status === 'REJECTED' ? 'bg-[#3A1520] text-danger' : 'bg-line text-soft'}`}>
            {c.status === 'REJECTED' ? <XCircle className="h-8 w-8" aria-hidden="true" /> : c.status === 'EXPIRED' ? <Clock className="h-8 w-8" aria-hidden="true" /> : <AlertTriangle className="h-8 w-8" aria-hidden="true" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-bold text-white">
              {c.status === 'REJECTED' ? 'Payment not confirmed' : c.status === 'EXPIRED' ? 'This checkout expired' : 'Checkout cancelled'}
            </h2>
            <p className="mt-1 text-muted">
              {c.status === 'REJECTED'
                ? `Reason: ${c.rejectReason}. ${lateReceipt ? 'If you did pay, upload a clear receipt below.' : `If you did pay, message us with reference ${c.reference}.`}`
                : c.status === 'EXPIRED'
                  ? lateReceipt
                    ? `No receipt was uploaded within ${PAY_WINDOW_MINUTES} minutes. Already paid? Upload your receipt below and we’ll still deliver, as long as the items are in stock.`
                    : `No receipt was uploaded within ${PAY_WINDOW_MINUTES} minutes, so the items went back on sale. If you already paid, message us with reference ${c.reference}.`
                  : 'Nothing was charged.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href={links.buyAgain(c.listing.id)} className="btn btn-primary btn-sm">Buy again</Link>
              <a href={supportLink(`Hi, about checkout ${c.reference}`)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">Telegram support</a>
            </div>
          </div>
        </section>
      )}

      {lateReceipt && (
        <section aria-labelledby="late" className="card p-6">
          <h2 id="late" className="mb-1 text-lg font-semibold text-white">{c.status === 'REJECTED' ? 'Send a new receipt' : `Already paid ${naira(c.amount)}?`}</h2>
          <p className="mb-4 text-sm text-muted">Upload your transfer receipt. Reference: <span className="font-mono text-white">{c.reference}</span></p>
          <ProofForm checkoutId={c.id} banks={banks.map((b) => ({ id: b.id, label: `${b.bankName} · ${b.accountNumber}` }))} defaultName={user.name} />
        </section>
      )}
    </>
  );

  if (!brand) {
    return (
      <>
      <Link href={links.orders} className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:text-white">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My orders
      </Link>

      {/* Header */}
      <section className="relative overflow-hidden rounded-3xl border border-line2 bg-gradient-to-br from-[#1B1747] via-panel to-panel2 p-6 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-accent/30 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <PlatformTile platform={c.listing.platform} size={56} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted">Checkout · <span className="font-mono text-white">{c.reference}</span></p>
            <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">{c.quantity} × {c.listing.title}</h1>
            <p className="text-sm text-muted">{naira(c.unitPrice)} each · started {formatDate(c.createdAt)}</p>
          </div>
          <div className="text-right">
            <div className="text-sm text-muted">Total</div>
            <div className="font-display text-3xl font-bold text-white">{naira(c.amount)}</div>
          </div>
        </div>

        {step > 0 && (
          <ol className="relative mt-6 flex items-center gap-2" aria-label="Checkout progress">
            {STEPS.map((label, i) => {
              const n = i + 1;
              const done = n < step || (n === 3 && step === 3);
              const on = n === step && step !== 3;
              return (
                <li key={label} aria-current={on ? 'step' : undefined} className="flex flex-1 items-center gap-2">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-success text-ink' : on ? 'bg-accent text-white ring-4 ring-accent/25' : 'bg-line text-muted'}`}>
                    {done ? <Check className="h-4 w-4" aria-hidden="true" /> : n}
                  </span>
                  <span className={`hidden text-[13px] sm:inline ${on ? 'font-semibold text-white' : 'text-muted'}`}>{label}</span>
                  {n < 3 && <span className={`h-px flex-1 ${done ? 'bg-success' : 'bg-line2'}`} aria-hidden="true" />}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {sp.payerror && c.status !== 'COMPLETED' && <p role="alert" className="alert-error">{sp.payerror}</p>}

      {body}
      {(c.status === 'AWAITING_PAYMENT' || c.status === 'UNDER_REVIEW') && <TrustBadges />}
      <SupportBox title="Need help with this order?" message={`Hi, about checkout ${c.reference}`} />
    </>
    );
  }

  // ── Shop website layout: hero, steps, and an order summary beside the payment ──
  const title =
    c.status === 'AWAITING_PAYMENT' ? 'Complete your order'
    : c.status === 'UNDER_REVIEW' ? 'Confirming your payment'
    : c.status === 'COMPLETED' ? 'Your order is ready'
    : 'This order has ended';
  const shopSteps = ['Order placed', 'Payment', 'Delivered'];
  const at = c.status === 'COMPLETED' ? 4 : c.status === 'AWAITING_PAYMENT' || c.status === 'UNDER_REVIEW' ? 2 : 0;

  return (
    <>
      <Link href={links.orders} className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline" style={{ color: brand.to }}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My orders
      </Link>

      <section className="theme-fixed relative overflow-hidden rounded-3xl p-6 text-white sm:p-8" style={{ background: `linear-gradient(130deg, ${brand.from}, ${brand.via} 60%, ${brand.to})` }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[13px] font-semibold"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> Secure checkout</span>
          <span className="font-mono text-[13px] text-white/75">#{c.reference}</span>
        </div>
        <h1 className="relative mt-4 font-display text-[clamp(26px,5vw,40px)] font-extrabold leading-tight">{title}</h1>
        <p className="relative mt-1 text-white/80">{c.quantity} × {c.listing.title}</p>
        {at > 0 && (
          <ol className="relative mt-6 grid grid-cols-3 gap-2" aria-label="Order progress">
            {shopSteps.map((label, i) => {
              const n = i + 1;
              const done = n < at;
              const on = n === at;
              return (
                <li key={label} aria-current={on ? 'step' : undefined}>
                  <span className={`block h-1.5 rounded-full ${done ? 'bg-[#22C55E]' : on ? 'bg-white' : 'bg-white/20'}`} />
                  <span className={`mt-2 flex items-center gap-1.5 text-[13px] ${done || on ? 'font-semibold text-white' : 'text-white/60'}`}>
                    {done ? <CheckCircle2 className="h-4 w-4 text-[#22C55E]" aria-hidden="true" /> : <span className={`h-2 w-2 rounded-full ${on ? 'animate-pulse bg-white' : 'bg-white/40'}`} />}
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {sp.payerror && c.status !== 'COMPLETED' && <p role="alert" className="alert-error">{sp.payerror}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">{body}</div>

        <aside className="space-y-4 lg:sticky lg:top-44" aria-label="Order summary">
          <section className="card overflow-hidden">
            <h2 className="border-b border-line px-5 py-3.5 text-sm font-semibold uppercase tracking-wide text-muted">Order summary</h2>
            <div className="flex items-center gap-3 px-5 py-4">
              <PlatformTile platform={c.listing.platform} size={52} />
              <div className="min-w-0">
                <p className="line-clamp-2 font-semibold leading-snug text-white">{c.listing.title}</p>
                <p className="text-[13px] text-muted">Sold by {brand.name}{brand.verified ? ' ✓' : ''}</p>
              </div>
            </div>
            <dl className="space-y-2 border-t border-line px-5 py-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Price each</dt><dd className="text-white">{naira(c.unitPrice)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Quantity</dt><dd className="text-white">× {c.quantity}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Service fee</dt><dd className="font-semibold text-[#22C55E]">Free</dd></div>
              <div className="flex items-end justify-between border-t border-line pt-3">
                <dt className="font-semibold text-white">Total</dt>
                <dd className="font-display text-2xl font-bold text-white">{naira(c.amount)}</dd>
              </div>
            </dl>
            <div className="flex items-center justify-between gap-2 border-t border-line bg-panel2/50 px-5 py-3 text-[13px]">
              <span className="text-muted">Ref <span className="font-mono text-white">{c.reference}</span> · {formatDate(c.createdAt)}</span>
              <CopyButton value={c.reference} label="Order reference" />
            </div>
          </section>
          <section className="card space-y-3 p-5 text-sm">
            {[
              { icon: Zap, text: 'Logins delivered instantly after payment' },
              { icon: ShieldCheck, text: 'Refund to your wallet if it isn’t as described' },
              { icon: Lock, text: 'Payments encrypted and processed by Paystack' },
            ].map(({ icon: Icon, text }) => (
              <p key={text} className="flex items-center gap-3 text-soft">
                <Icon className="h-4 w-4 shrink-0" style={{ color: brand.to }} aria-hidden="true" /> {text}
              </p>
            ))}
            <a href={supportLink(`Hi, I need help with order ${c.reference} from ${brand.name}`)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost mt-1 w-full">
              Need help? Chat with support on Telegram
            </a>
          </section>
        </aside>
      </div>
    </>
  );
}
