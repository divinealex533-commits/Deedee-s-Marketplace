import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, BadgeCheck, CalendarDays, ChevronDown, CreditCard, Lock, Package, ShieldCheck, ShoppingBag, Sparkles, Star, UserPlus, Zap } from 'lucide-react';
import { SiWhatsapp } from 'react-icons/si';
import { getSession } from '@/lib/auth';
import { naira } from '@/lib/format';
import { SITE_URL } from '@/lib/site';
import { getShop, shopDisplayName, shopIsOpen, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import { reviewAuthor } from '@/lib/reviews';
import CopyButton from '@/components/CopyButton';
import ListingImage from '@/components/ListingImage';
import { PlatformBadge } from '@/components/PlatformIcon';
import ShopLogo from './ShopLogo';
import { shopItems, shopSummary } from './data';

export const dynamic = 'force-dynamic';

export default async function ShopHome({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop?.shopSlug) notFound();
  const name = shopDisplayName(shop);
  const theme = shopTheme(shop.shopColor);
  const open = shopIsOpen(shop);
  const L = shopLinks(shop.shopSlug);

  const [items, { sold, customers, reviews, avg }, session] = await Promise.all([shopItems(shop.id, open), shopSummary(shop.id), getSession()]);
  const quotes = reviews.filter((r) => r.comment.trim().length > 3).slice(0, 6);
  const popular = [...items].sort((a, b) => b.sold - a.sold || b.createdAt - a.createdAt).slice(0, 3);

  const link = `${SITE_URL}${L.home}`;
  const share = `https://wa.me/?text=${encodeURIComponent(`Check out ${name}: ${link}`)}`;
  const signup = L.signup();
  const login = L.login();

  const stats = [
    { icon: Package, value: items.length.toLocaleString(), label: items.length === 1 ? 'product' : 'products' },
    { icon: ShoppingBag, value: sold.toLocaleString(), label: 'sold' },
    ...(reviews.length ? [{ icon: Star, value: avg.toFixed(1), label: `rating (${reviews.length})` }] : []),
    { icon: CalendarDays, value: shop.createdAt.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }), label: 'joined' },
  ];

  const lightBtn = 'btn bg-white px-6 py-3.5 font-semibold hover:bg-white/90';
  const glassBtn = 'btn border border-white/40 bg-white/10 px-6 py-3.5 font-semibold text-white hover:bg-white/20';
  const sectionTitle = 'font-display text-2xl font-bold text-white sm:text-3xl';
  const accentBtn = 'btn theme-fixed text-white hover:brightness-110';

  return (
    <>
      {/* ── Hero ── */}
      <section className="theme-fixed relative overflow-hidden text-white" style={{ background: `linear-gradient(135deg, ${theme.from} 0%, ${theme.via} 55%, ${theme.to} 100%)` }}>
        <div aria-hidden="true" className="dd-bob pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-black/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(white 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
        <div className="container-x relative py-12 sm:py-20">
          <div className="flex flex-wrap items-center gap-5">
            <div className="rounded-[28px] bg-white/15 p-1.5 shadow-2xl shadow-black/30">
              <ShopLogo shop={shop} className="h-20 w-20 sm:h-24 sm:w-24" text="text-4xl" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Welcome to</p>
              <h1 className="break-words font-display text-[clamp(34px,7vw,64px)] font-bold leading-[1.02]">{name}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
                {open ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1"><BadgeCheck className="h-4 w-4" aria-hidden="true" /> Verified seller</span>
                ) : (
                  <span className="rounded-full bg-black/25 px-3 py-1">On a short break</span>
                )}
                {customers > 0 && <span className="rounded-full bg-white/15 px-3 py-1">{customers.toLocaleString()} happy customer{customers === 1 ? '' : 's'}</span>}
              </p>
            </div>
          </div>
          {shop.shopBio && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/90 sm:text-xl">{shop.shopBio}</p>}

          <dl className="mt-8 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map(({ icon: Icon, value, label }) => (
              <div key={label} className="rounded-2xl p-4 ring-1 ring-white/15 backdrop-blur" style={{ background: 'rgba(255,255,255,0.1)' }}>
                <Icon className="h-5 w-5 text-white/80" aria-hidden="true" />
                <dd className="mt-2 font-display text-2xl font-bold">{value}</dd>
                <dt className="text-[13px] text-white/75">{label}</dt>
              </div>
            ))}
          </dl>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {session ? (
              <Link href={L.products} className={lightBtn} style={{ color: theme.ink }}>
                Shop now <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link href={signup} className={lightBtn} style={{ color: theme.ink }}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" /> Create free account to shop
                </Link>
                <Link href={login} className={glassBtn}>
                  I have an account <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            )}
            <a href={share} target="_blank" rel="noopener noreferrer" className={glassBtn}>
              <SiWhatsapp className="h-4 w-4" aria-hidden="true" /> Share shop
            </a>
          </div>
        </div>
      </section>

      {session ? (
        /* ── Popular right now (logged in) ── */
        popular.length > 0 && (
          <section aria-labelledby="pop-h" className="container-x pt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="pop-h" className={sectionTitle}>Popular right now</h2>
              <Link href={L.products} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: theme.to }}>
                See all {items.length} products <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {popular.map((l) => (
                <li key={l.id}>
                  <Link href={L.product(l.id)} className="card group flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-line2">
                    <ListingImage id={l.id} imageAt={l.imageAt ? new Date(l.imageAt) : null} platform={l.platform} title={l.title} className="aspect-[16/9]" />
                    <div className="flex flex-1 flex-col gap-2 p-5">
                      <PlatformBadge platform={l.platform} />
                      <h3 className="line-clamp-2 font-semibold text-white">{l.title}</h3>
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <span className="font-display text-xl font-bold text-white">{naira(l.price)}</span>
                        <span className="text-[13px] text-success">{l.stock} in stock</span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : (
        /* ── Members-only (logged out) ── */
        <section aria-labelledby="locked-h" className="container-x pt-10">
          <div className="card relative overflow-hidden">
            <ul aria-hidden="true" className="grid select-none gap-4 p-5 opacity-60 blur-[6px] sm:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <li key={i} className={`rounded-2xl border border-line bg-panel2 p-4 ${i > 0 ? 'hidden sm:block' : ''}`}>
                  <div className="aspect-[16/9] rounded-xl" style={{ background: `linear-gradient(135deg, ${theme.via}, ${theme.to})` }} />
                  <div className="mt-3 h-4 w-3/4 rounded bg-line2" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-line" />
                  <div className="mt-4 flex items-center justify-between">
                    <div className="h-6 w-20 rounded bg-line2" />
                    <div className="h-9 w-24 rounded-xl" style={{ background: theme.to }} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink/55 p-6 text-center">
              <span className="theme-fixed flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-xl" style={{ background: theme.to }}>
                <Lock className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 id="locked-h" className="mt-4 font-display text-xl font-bold text-white sm:text-2xl">
                {items.length > 0 ? `${items.length} product${items.length === 1 ? '' : 's'} waiting for you` : 'Members-only shop'}
              </h2>
              <p className="mt-1 max-w-md text-soft">Log in or create a free account to see products, prices and stock.</p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Link href={signup} className={accentBtn} style={{ background: theme.to }}>Create free account</Link>
                <Link href={login} className="btn btn-ghost">Log in</Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Why buy here ── */}
      <section aria-labelledby="why-h" className="container-x pt-12">
        <h2 id="why-h" className={sectionTitle}>Why shop with {name}</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-3">
          {[
            { icon: CreditCard, title: 'Pay your way', text: 'Card, bank transfer, USSD or wallet. Whatever is easiest for you.' },
            { icon: Zap, title: 'Instant delivery', text: 'Your login shows on your order the moment your payment is confirmed.' },
            { icon: ShieldCheck, title: 'Buyer protection', text: 'If it isn’t as described, report it and get your money back to your wallet.' },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="card p-5">
              <span className="theme-fixed flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: `linear-gradient(135deg, ${theme.via}, ${theme.to})` }}>
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-white">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ── How to buy ── */}
      <section aria-labelledby="how-h" className="container-x pt-12">
        <h2 id="how-h" className={sectionTitle}>How to buy</h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-3">
          {[
            { icon: UserPlus, title: session ? 'You’re logged in' : 'Create your free account', text: session ? 'You can see everything in the shop.' : 'It takes less than a minute. Already have one? Just log in.' },
            { icon: ShoppingBag, title: 'Pick what you want', text: 'See every product, price and how many are in stock.' },
            { icon: Sparkles, title: 'Pay and get it instantly', text: 'Pay by card, transfer or wallet. Your login shows right away.' },
          ].map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="card relative p-5">
              <span className="absolute right-5 top-4 font-display text-4xl font-bold text-line2">{i + 1}</span>
              <span className="theme-fixed flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ background: theme.to }}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-white">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Reviews ── */}
      {quotes.length > 0 && (
        <section aria-labelledby="reviews-h" className="container-x pt-12">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="reviews-h" className={sectionTitle}>What customers say</h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-panel px-3 py-1 text-sm font-semibold text-soft">
              <Star className="h-4 w-4 fill-[#F5B301] text-[#F5B301]" aria-hidden="true" /> {avg.toFixed(1)} from {reviews.length} review{reviews.length === 1 ? '' : 's'}
            </span>
          </div>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {quotes.map((r) => (
              <li key={r.id} className="card flex flex-col gap-3 p-5">
                <span className="flex gap-0.5" aria-label={`${r.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} className={`h-4 w-4 ${i < r.rating ? 'fill-[#F5B301] text-[#F5B301]' : 'text-line2'}`} aria-hidden="true" />
                  ))}
                </span>
                <p className="flex-1 text-soft">“{r.comment}”</p>
                <p className="text-sm text-muted"><span className="font-semibold text-white">{reviewAuthor(r)}</span> · verified buyer</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── FAQ ── */}
      <section aria-labelledby="faq-h" className="container-x pt-12">
        <h2 id="faq-h" className={sectionTitle}>Questions</h2>
        <div className="mt-5 space-y-3">
          {[
            { q: 'Why do I need an account?', a: 'Your account is where your logins are delivered and kept safe. It’s free and takes less than a minute.' },
            { q: 'How do I pay?', a: 'Pay by card, bank transfer or USSD at checkout, or top up your wallet and pay from it.' },
            { q: 'How fast will I get my order?', a: 'Instantly. As soon as your payment is confirmed, the login shows on your order.' },
            { q: 'What if something is wrong with it?', a: 'Report it from your order. If it isn’t as described, you get your money back to your wallet.' },
          ].map(({ q, a }) => (
            <details key={q} className="card group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-white">
                {q}
                <ChevronDown className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="mt-3 text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── Final call to action ── */}
      <section className="container-x py-12">
        <div className="theme-fixed relative overflow-hidden rounded-3xl p-8 text-center text-white sm:p-12" style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.via} 55%, ${theme.to})` }}>
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <h2 className="relative font-display text-[clamp(26px,5vw,40px)] font-bold">{session ? `Find something you like` : `Ready to shop ${name}?`}</h2>
          <p className="relative mx-auto mt-2 max-w-md text-white/85">{session ? 'Everything in stock is delivered instantly.' : 'Create your free account and see everything in stock.'}</p>
          <div className="relative mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            {session ? (
              <Link href={L.products} className={lightBtn} style={{ color: theme.ink }}>Browse products <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            ) : (
              <>
                <Link href={signup} className={lightBtn} style={{ color: theme.ink }}>Create free account</Link>
                <Link href={login} className={glassBtn}>Log in</Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ── Share ── */}
      <section className="container-x pb-12">
        <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <ShopLogo shop={shop} className="h-12 w-12" text="text-xl" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">Share {name}</p>
            <p className="truncate text-sm text-muted">{link.replace(/^https?:\/\//, '')}</p>
          </div>
          <div className="flex gap-2">
            <CopyButton value={link} label="Shop link" />
            <a href={share} target="_blank" rel="noopener noreferrer" className="btn bg-whatsapp text-white hover:brightness-110">
              <SiWhatsapp className="h-4 w-4" aria-hidden="true" /> WhatsApp
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
