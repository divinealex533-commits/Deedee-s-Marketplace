import Link from 'next/link';
import SisterSiteBanner from '@/components/SisterSiteBanner';
import VerifyBanner from '@/components/VerifyBanner';
import { unstable_cache } from 'next/cache';
import {
  ArrowRight, Check, ChevronDown, Landmark, LayoutGrid, Mail, MessageCircle, Send, ShieldCheck, Store, Trophy, Wallet, Zap,
} from 'lucide-react';
import { prisma } from '@/lib/db';
import { reviewAuthor } from '@/lib/reviews';
import ReviewCarousel from '@/components/ReviewCarousel';
import Stars from '@/components/Stars';
import { PLATFORMS, site, telegramChannelLink, whatsappLink } from '@/lib/site';
import { naira } from '@/lib/format';
import { longDate, getGiveawayConfig, giveawayPhase } from '@/lib/giveaway';
import CategoryTile from '@/components/CategoryTile';
import { PlatformTile } from '@/components/PlatformIcon';

// Numbers and stock refresh every 60 seconds: fast pages, quiet database.
const getHomeData = unstable_cache(
  async () => {
    try {
      const [users, delivered, inStock, listings] = await Promise.all([
        prisma.user.count({ where: { role: 'USER' } }),
        prisma.order.count({ where: { status: { not: 'REFUNDED' } } }),
        prisma.credential.count({ where: { status: 'AVAILABLE', listing: { active: true } } }),
        prisma.listing.findMany({
          where: { active: true, OR: [{ credentials: { some: { status: 'AVAILABLE' } } }, { supplierStock: { gt: 0 } }] },
          select: { platform: true, supplierStock: true, category: { select: { name: true, emoji: true, order: true } }, _count: { select: { credentials: { where: { status: 'AVAILABLE' } } } } },
        }),
      ]);
      // Homepage shows categories only; the listings themselves are in the marketplace after login
      // Grouped by category (Admin → Categories); listings without one are grouped by platform
      const byCategory = new Map<string, { name: string; emoji: string; order: number; stock: number }>();
      for (const l of listings) {
        const name = l.category?.name ?? l.platform;
        const g = byCategory.get(name) ?? { name, emoji: l.category?.emoji ?? '', order: l.category?.order ?? 1000, stock: 0 };
        g.stock += l._count.credentials + l.supplierStock;
        byCategory.set(name, g);
      }
      const categories = [...byCategory.values()].sort((a, b) => a.order - b.order || b.stock - a.stock);
      const [latest, overall] = await Promise.all([
        prisma.review.findMany({
          where: { hidden: false, comment: { not: '' }, rating: { gte: 4 } },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { user: { select: { name: true } }, listing: { select: { title: true } } },
        }),
        prisma.review.aggregate({ where: { hidden: false }, _avg: { rating: true }, _count: { _all: true } }),
      ]);
      // Hot deals: real in-stock products (yours first, then JosixLog's best-stocked)
      const dealSelect = { id: true, title: true, platform: true, price: true } as const;
      const [ownDeals, supDeals] = await Promise.all([
        prisma.listing.findMany({ where: { active: true, supplier: null, credentials: { some: { status: 'AVAILABLE' } } }, orderBy: { createdAt: 'desc' }, take: 2, select: dealSelect }),
        prisma.listing.findMany({ where: { active: true, supplier: { not: null }, supplierStock: { gt: 20 }, supplierCost: { gte: 10000 } }, orderBy: { supplierStock: 'desc' }, take: 4, select: dealSelect }),
      ]);
      const deals = [...ownDeals, ...supDeals].slice(0, 4);
      return {
        users,
        delivered,
        products: listings.length,
        deals,
        inStock: inStock + listings.reduce((n, l) => n + l.supplierStock, 0),
        reviews: latest.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, name: reviewAuthor(r), item: r.listing?.title ?? null, source: r.source })),
        overall: { avg: overall._avg.rating ?? 0, count: overall._count._all },
        categories,
      };
    } catch {
      return { users: 0, delivered: 0, products: 0, deals: [] as { id: string; title: string; platform: string; price: number }[], inStock: 0, categories: [] as { name: string; emoji: string; order: number; stock: number }[], reviews: [], overall: { avg: 0, count: 0 } };
    }
  },
  ['home-data-v7'],
  { revalidate: 60 },
);

const POPULAR = PLATFORMS.filter((p) => p !== 'Other');

const faqs = [
  ['Is it free to create an account?', 'Yes. Signing up is free. You only pay for what you buy.'],
  ['How do I pay?', 'Open Wallet after you sign up, transfer to the account shown there from any Nigerian bank, and upload a screenshot of the receipt. We confirm it and credit your wallet, usually within minutes.'],
  ['How fast do I get my login?', 'Paying from your wallet? Instantly, in My orders. Paying by transfer at checkout? As soon as we confirm your payment.'],
  ['What if it doesn’t work?', 'Open the order and tap “Report a problem”. We check it and refund your wallet if it isn’t as described.'],
  ['Can I sell on DeeDee’s?', 'Yes. Sign up and choose “Sell” to open your own shop and get paid to your bank.'],
];

export default async function HomePage() {
  const [{ products, deals, categories, reviews, overall }, giveaway] = await Promise.all([getHomeData(), getGiveawayConfig()]);
  const shown: { name: string; emoji: string; stock: number }[] = (categories.length
    ? categories
    : POPULAR.slice(0, 8).map((name) => ({ name, emoji: '', stock: 0 }))).slice(0, 7);

  return (
    <>
      {/* Slim giveaway bar */}
      {giveaway.enabled && giveawayPhase(giveaway) === 'live' && (
        <div className="container-x pt-3">
          <Link href="/giveaway" className="theme-fixed group flex items-center gap-3 rounded-full bg-gradient-to-r from-[#1E1466] via-[#3A22B8] to-accent py-1.5 pl-1.5 pr-4 text-white shadow-lg shadow-accent/25">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FCD34D] text-[#3A2A00]"><Trophy className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">Win an {giveaway.prizes[0]}: refer friends, top 3 win</span>
            <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-[#FCD34D]">Join <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
          </Link>
        </div>
      )}

      {/* ───────────── 1. HERO ───────────── */}
      <section id="home" className="relative overflow-hidden">
        <div aria-hidden="true" className="auth-grid pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hero-blob pointer-events-none absolute -left-32 -top-32 h-[480px] w-[480px] rounded-full bg-accent/40" />

        <div className="container-x relative flex flex-wrap items-center gap-12 pb-24 pt-12 sm:pt-16 lg:pb-28">
          <div className="min-w-0 flex-[1_1_480px]">
            {products > 0 && (
              <p className="inline-flex items-center gap-2 rounded-full border border-line2 bg-panel/70 px-3.5 py-1.5 text-sm text-soft backdrop-blur">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-pulse-dot rounded-full bg-success" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                </span>
                {products.toLocaleString()} products in stock
              </p>
            )}
            <p className="mt-6 text-xl font-semibold text-soft">Welcome to</p>
            <h1 className="mt-1 font-display text-[clamp(44px,6.6vw,78px)] font-bold leading-[1] tracking-tight text-white">
              DeeDee’s <span className="text-gradient">Marketplace</span>
            </h1>
            <p className="mt-4 text-[clamp(20px,2.4vw,26px)] font-bold text-white">Premium accounts, delivered fast.</p>
            <p className="mt-3 max-w-xl text-lg leading-relaxed text-muted">
              Buy social media and email accounts, fund your wallet from your bank app, and get your login straight in your dashboard. Or open your own shop and sell.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className="btn btn-primary group px-7 py-4 text-base shadow-xl shadow-accent/40">
                Start shopping <ArrowRight className="h-[18px] w-[18px] transition group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <a href={telegramChannelLink} target="_blank" rel="noopener noreferrer" className="btn btn-ghost px-7 py-4 text-base">
                <Send className="h-[18px] w-[18px]" aria-hidden="true" /> Join our Telegram
              </a>
            </div>
            <p className="mt-4 text-sm text-muted">Already have an account? <Link href="/login" className="font-semibold text-accent-text hover:text-white">Log in</Link></p>
          </div>

          {/* Dashboard preview */}
          <div className="relative mx-auto w-full max-w-[340px] flex-[1_1_300px]">
            <div aria-hidden="true" className="absolute inset-8 rounded-[48px] bg-accent/40 blur-3xl" />
            <div className="glow-card relative space-y-3 rounded-[36px] border border-line2 bg-panel/95 p-4 shadow-2xl shadow-black/50 backdrop-blur-xl">
              <div className="theme-fixed flex items-center justify-between rounded-[22px] bg-accent p-4 text-white">
                <div>
                  <div className="text-xs text-white/80">Wallet</div>
                  <div className="font-display text-2xl font-bold">Ready to shop</div>
                </div>
                <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#2E1FA0]">Top up</span>
              </div>
              {(deals.length ? deals.slice(0, 2) : []).map((d, i) => (
                <div key={d.id} className="flex items-center gap-3 rounded-2xl border border-line bg-panel2 p-3">
                  <PlatformTile platform={d.platform} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">{d.title}</div>
                    <div className={`text-[12px] ${i === 0 ? 'text-success' : 'text-muted'}`}>{i === 0 ? 'Delivered · login ready' : `${naira(d.price)} · in stock`}</div>
                  </div>
                </div>
              ))}
              <div className="rounded-2xl border border-line bg-ink/60 p-3 font-mono text-[13px]">
                <div className="flex justify-between text-muted"><span>Login</span><span className="text-white">page•••@gmail.com</span></div>
                <div className="mt-1.5 flex items-center gap-1.5 font-sans text-sm font-semibold text-success"><Check className="h-4 w-4" aria-hidden="true" /> Delivered to My orders</div>
              </div>
              <p className="text-center text-[12px] text-muted">Example of your dashboard</p>
            </div>
          </div>
        </div>
      </section>

      {/* ───────────── TRUST STRIP ───────────── */}
      <section aria-label="Why it’s safe" className="container-x relative -mt-14">
        <ul className="grid gap-4 rounded-3xl border border-line2 bg-panel p-5 shadow-2xl shadow-black/30 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: ShieldCheck, label: 'Refund protection' },
            { icon: Zap, label: 'Instant delivery' },
            { icon: Landmark, label: 'Pay by bank transfer' },
            { icon: MessageCircle, label: 'WhatsApp & Telegram help' },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/15"><Icon className="h-5 w-5 text-accent-text" aria-hidden="true" /></span>
              <span className="font-semibold text-white">{label}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ───────────── GIVEAWAY PROMO ───────────── */}
      {giveaway.enabled && giveawayPhase(giveaway) !== 'ended' && (
        <section aria-label="Referral giveaway" className="container-x pt-10">
          <Link href="/giveaway" className="theme-fixed group relative flex flex-wrap items-center gap-5 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1E1466] via-[#3A22B8] to-accent p-6 text-white shadow-2xl shadow-accent/25 sm:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[#FCD34D]/25 blur-3xl" />
            <span className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#FCD34D] text-[#3A2A00]"><Trophy className="h-8 w-8" aria-hidden="true" /></span>
            <div className="relative min-w-0 flex-[1_1_260px]">
              <p className="text-[13px] font-bold uppercase tracking-wide text-[#FCD34D]">Referral giveaway</p>
              <h2 className="mt-1 font-display text-[clamp(24px,3vw,32px)] font-bold leading-tight">Win an {giveaway.prizes[0]}, a website, or a mystery prize</h2>
              <p className="mt-1 text-white/80">Refer friends who deposit {naira(giveaway.minDeposit * 100)}+. Top 3 referrers win. Ends {longDate(giveaway.end)}.</p>
            </div>
            <span className="btn relative bg-white font-semibold text-[#2E1FA0] group-hover:bg-white/90">See how to win <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
          </Link>
        </section>
      )}

      {/* ───────────── SISTER SITE: ElmaBoost ───────────── */}
      <section aria-label="Our sister website" className="container-x pt-10">
        <SisterSiteBanner />
        <div className="mt-3"><VerifyBanner /></div>
      </section>

      {/* ───────────── 2. CATEGORIES ───────────── */}
      <section id="stock" className="container-x scroll-mt-24 pt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-3">Popular categories</p>
            <h2 className="h-section">Find the account you need</h2>
          </div>
          <Link href="/signup" className="btn btn-ghost">All categories <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {shown.map(({ name, emoji, stock }) => (
            <li key={name}>
              <Link href="/signup" className="card group flex h-full flex-col items-center gap-3 p-5 text-center transition hover:-translate-y-0.5 hover:border-accent hover:shadow-xl hover:shadow-accent/20">
                <CategoryTile name={name} emoji={emoji} size={52} />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-white">{name}</div>
                  <div className="text-[13px] text-muted">{stock ? `${stock.toLocaleString()} in stock` : 'New stock soon'}</div>
                </div>
              </Link>
            </li>
          ))}
          <li>
            <Link href="/signup" className="card flex h-full flex-col items-center justify-center gap-3 p-5 text-center transition hover:-translate-y-0.5 hover:border-accent">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-accent/15"><LayoutGrid className="h-6 w-6 text-accent-text" aria-hidden="true" /></span>
              <span className="font-semibold text-white">More</span>
            </Link>
          </li>
        </ul>
      </section>

      {/* ───────────── 3. HOT DEALS (real products and prices) ───────────── */}
      {deals.length > 0 && (
        <section aria-labelledby="deals" className="container-x pt-16">
          <div className="flex flex-wrap items-center gap-8 rounded-[32px] border border-line2 bg-gradient-to-br from-accent/15 via-panel to-panel p-6 sm:p-8">
            <div className="min-w-0 flex-[1_1_220px]">
              <p className="eyebrow mb-2">In stock now</p>
              <h2 id="deals" className="font-display text-[clamp(28px,3.4vw,38px)] font-bold text-white">Hot deals for you</h2>
              <p className="mt-2 text-muted">Live prices from the shop.</p>
              <Link href="/signup" className="btn btn-primary mt-5">View all products <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </div>
            <ul className="grid min-w-0 flex-[3_1_560px] grid-cols-2 gap-3 lg:grid-cols-4">
              {deals.map((d) => (
                <li key={d.id} className="card flex flex-col items-center gap-3 p-4 text-center">
                  <PlatformTile platform={d.platform} size={56} />
                  <div className="line-clamp-2 min-h-[2.6em] text-[15px] font-semibold leading-tight text-white">{d.title}</div>
                  <div className="font-display text-lg font-bold text-accent-text">{naira(d.price)}</div>
                  <Link href={`/dashboard/marketplace/${d.id}`} className="btn btn-primary btn-sm w-full">Buy now</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ───────────── 4. HOW IT WORKS ───────────── */}
      <section id="how" className="container-x scroll-mt-24 pt-20">
        <p className="eyebrow mb-3">How it works</p>
        <h2 className="h-section">Three steps to your login</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { title: 'Fund your wallet', text: 'Transfer from any Nigerian bank app and upload the receipt.' },
            { title: 'Pick an account', text: 'Preview it, then tap Buy now.' },
            { title: 'Get your login', text: 'It’s in My orders straight away. Not delivered? Refunded.' },
          ].map((s, i) => (
            <li key={s.title} className="card p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent font-display text-lg font-bold text-white shadow-lg shadow-accent/40">{i + 1}</span>
              <h3 className="mt-4 text-lg font-semibold text-white">{s.title}</h3>
              <p className="mt-1.5 text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ───────────── 5. REMARKS + REAL REVIEWS ───────────── */}
      <section id="why" className="container-x scroll-mt-24 pt-20">
        <p className="eyebrow mb-3">Why people like it</p>
        <h2 className="h-section">Easy from start to finish</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { title: 'Wow, easy to set up', text: 'Sign up with your email and you’re in. No long forms.', icon: Check },
            { title: 'No struggles to pay', text: 'Transfer from your bank app. No card, no stress.', icon: Wallet },
            { title: 'Login in seconds', text: 'Your account shows in My orders the moment you buy.', icon: Zap },
          ].map(({ title, text, icon: Icon }) => (
            <div key={title} className="glow-card card p-6">
              <Icon className="h-6 w-6 text-accent-text" aria-hidden="true" />
              <h3 className="mt-3 font-display text-xl font-bold text-white">{title}</h3>
              <p className="mt-1.5 text-muted">{text}</p>
            </div>
          ))}
        </div>

        {/* Real buyers only: shows once customers leave reviews */}
        {reviews.length > 0 && (
          <div className="mt-12">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">What buyers say</h3>
                <p className="mt-2 flex items-center gap-2 text-muted">
                  <Stars value={overall.avg} size={18} /> <strong className="text-white">{overall.avg.toFixed(1)}</strong> from {overall.count} review{overall.count === 1 ? '' : 's'}
                </p>
              </div>
              <Link href="/reviews" className="btn btn-ghost">All reviews <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </div>
            <div className="mt-6">
              <ReviewCarousel reviews={reviews} />
            </div>
          </div>
        )}
      </section>

      {/* ───────────── 6. SELLER + READY ───────────── */}
      <section id="sell" className="container-x scroll-mt-24 pt-20">
        <div className="flex flex-wrap gap-4">
          <div className="card flex min-w-0 flex-[1_1_320px] flex-col gap-3 p-7">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-accent/15 px-3 py-1 text-sm font-semibold text-accent-text"><Store className="h-4 w-4" aria-hidden="true" /> Sell on DeeDee’s</span>
            <h2 className="font-display text-2xl font-bold text-white">Open your own shop</h2>
            <p className="text-muted">₦15,000 a month. Your products go live straight away and you withdraw earnings to your bank.</p>
            <Link href="/signup" className="btn btn-ghost mt-1 w-fit">Become a seller <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          </div>
          <div className="theme-fixed relative flex min-w-0 flex-[2_1_520px] flex-wrap items-center justify-between gap-6 overflow-hidden rounded-[28px] bg-gradient-to-br from-accent to-[#3A22B8] p-8 text-white shadow-2xl shadow-accent/30">
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
            <div className="relative">
              <h2 className="font-display text-[clamp(26px,3.2vw,36px)] font-bold">Ready to get started?</h2>
              <p className="mt-2 text-white/85">Create your free account in a minute.</p>
            </div>
            <Link href="/signup" className="btn relative bg-white px-7 py-4 text-base font-semibold text-[#3A22B8] hover:bg-white/90">
              Create free account <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ───────────── 7. FAQ ───────────── */}
      <section id="faq" className="container-x scroll-mt-24 pt-20">
        <div className="mx-auto max-w-3xl">
          <div className="text-center">
            <p className="eyebrow mb-3">FAQ</p>
            <h2 className="h-section">Common questions</h2>
          </div>
          <div className="mt-10 space-y-3">
            {faqs.map(([q, a]) => (
              <details key={q} className="card group [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-[17px] font-semibold text-white">
                  {q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="px-6 pb-5 text-[15px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── 8. CONTACT ───────────── */}
      <section id="support" className="container-x scroll-mt-24 py-20">
        <div className="card p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-white">Talk to us</h2>
          <p className="mt-1 text-muted">Questions before you buy? We reply on WhatsApp, Telegram and email.</p>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            <a href={whatsappLink('Hello, I have a question about DeeDee’s Marketplace')} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border border-line bg-panel2 p-4 transition hover:border-accent">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-whatsapp text-white"><MessageCircle className="h-5 w-5" aria-hidden="true" /></span>
              <span><span className="block font-semibold text-white">WhatsApp</span><span className="text-sm text-muted">{site.whatsappDisplay}</span></span>
            </a>
            <a href={telegramChannelLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border border-line bg-panel2 p-4 transition hover:border-accent">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#229ED9] text-white"><Send className="h-5 w-5" aria-hidden="true" /></span>
              <span><span className="block font-semibold text-white">Telegram channel</span><span className="text-sm text-muted">@{site.telegramChannel}</span></span>
            </a>
            <a href={`mailto:${site.email}`} className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-panel2 p-4 transition hover:border-accent">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent-text"><Mail className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0"><span className="block font-semibold text-white">Email</span><span className="block truncate text-sm text-muted">{site.email}</span></span>
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
