import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, BadgeCheck, ChevronDown, CreditCard, Search, ShieldCheck, Star, Zap } from 'lucide-react';
import { SiWhatsapp } from 'react-icons/si';
import { getSession } from '@/lib/auth';
import { naira } from '@/lib/format';
import { SITE_URL } from '@/lib/site';
import { getShop, shopDisplayName, shopIsOpen, shopLinks } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import { reviewAuthor } from '@/lib/reviews';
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
  const quotes = reviews.filter((r) => r.comment.trim().length > 3).slice(0, 8);
  const featured = [...items].sort((a, b) => b.sold - a.sold || b.createdAt - a.createdAt).slice(0, 8);
  const since = shop.createdAt.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

  const share = `https://wa.me/?text=${encodeURIComponent(`Check out ${name}: ${SITE_URL}${L.home}`)}`;

  const stats = [
    { value: items.length.toLocaleString(), label: items.length === 1 ? 'Product' : 'Products' },
    { value: sold.toLocaleString(), label: 'Sold' },
    reviews.length ? { value: `${avg.toFixed(1)}★`, label: 'Rating' } : { value: customers.toLocaleString(), label: customers === 1 ? 'Customer' : 'Customers' },
  ];

  return (
    <>
      {/* ── Hero: compact, so products show on the first screen ── */}
      <section className="theme-fixed relative overflow-hidden text-white" style={{ background: `linear-gradient(140deg, ${theme.from} 0%, ${theme.via} 60%, ${theme.to} 100%)` }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full blur-3xl" style={{ background: `${theme.to}66` }} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'radial-gradient(white 1px, transparent 1px)', backgroundSize: '20px 20px' }} />
        <div className="container-x relative pb-14 pt-7 sm:pb-20 sm:pt-12">
          <div className="flex items-center gap-4">
            <div className="rounded-[22px] bg-white/15 p-1 shadow-xl shadow-black/30 ring-1 ring-white/20">
              <ShopLogo shop={shop} className="h-16 w-16 sm:h-20 sm:w-20" text="text-3xl" />
            </div>
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 font-display text-[clamp(26px,6vw,46px)] font-bold leading-tight">
                <span className="truncate">{name}</span>
                {open && <BadgeCheck className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" aria-label="Verified seller" />}
              </h1>
              <p className="mt-0.5 text-sm text-white/75">{open ? 'Verified seller' : 'On a short break'} · Since {since}</p>
            </div>
          </div>

          {shop.shopBio && <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/90 sm:text-lg">{shop.shopBio}</p>}

          <dl className="mt-5 grid max-w-md grid-cols-3 divide-x divide-white/15 rounded-2xl ring-1 ring-white/15" style={{ background: 'rgba(255,255,255,0.09)' }}>
            {stats.map((s) => (
              <div key={s.label} className="px-3 py-3 text-center">
                <dd className="font-display text-xl font-bold leading-none sm:text-2xl">{s.value}</dd>
                <dt className="mt-1 text-[12px] text-white/70">{s.label}</dt>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex max-w-md gap-2">
            <Link href={L.products} className="btn flex-1 bg-white py-3.5 text-base font-semibold shadow-lg shadow-black/20 hover:bg-white/90" style={{ color: theme.ink }}>
              Shop now <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <a href={share} target="_blank" rel="noopener noreferrer" aria-label="Share this shop on WhatsApp" className="btn w-14 shrink-0 border border-white/30 bg-white/10 text-white hover:bg-white/20">
              <SiWhatsapp className="h-5 w-5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* ── Search bar (opens the full product list) ── */}
      <div className="container-x relative -mt-7 sm:-mt-8">
        <Link href={L.products} className="flex items-center gap-3 rounded-2xl border border-line2 bg-panel px-4 py-4 text-muted shadow-2xl shadow-black/40 transition hover:border-line2 hover:text-soft">
          <Search className="h-5 w-5 shrink-0" style={{ color: theme.to }} aria-hidden="true" />
          <span className="flex-1 truncate">Search {name}…</span>
          <span className="hidden rounded-lg bg-panel2 px-2 py-1 text-[12px] font-semibold text-soft sm:inline">{items.length} products</span>
        </Link>
      </div>

      {/* ── Featured (up to 8) ── */}
      <section aria-labelledby="feat-h" className="container-x pt-8">
        <div className="flex items-end justify-between gap-3">
          <h2 id="feat-h" className="font-display text-xl font-bold text-white sm:text-2xl">Featured</h2>
          <Link href={L.products} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: theme.to }}>
            See all <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        {featured.length ? (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {featured.map((l, i) => (
              <li key={l.id}>
                <Link href={L.product(l.id)} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-panel transition hover:-translate-y-0.5 hover:border-line2">
                  <div className="relative overflow-hidden">
                    <ListingImage id={l.id} imageAt={l.imageAt ? new Date(l.imageAt) : null} platform={l.platform} title={l.title} className="aspect-square transition duration-300 group-hover:scale-[1.03]" />
                    {i < 3 && l.sold > 0 && (
                      <span className="theme-fixed absolute left-2 top-2 rounded-full bg-[#F07B1D] px-2 py-0.5 text-[11px] font-bold text-white shadow">Bestseller</span>
                    )}
                    {l.stock <= 5 && (
                      <span className="theme-fixed absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">Only {l.stock} left</span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <PlatformBadge platform={l.platform} className="max-w-full self-start truncate !text-[11px]" />
                    <h3 className="mt-1 line-clamp-2 text-[13px] font-medium leading-snug text-soft sm:text-sm">{l.title}</h3>
                    <div className="mt-auto flex items-center justify-between gap-1 pt-2">
                      <span className="font-display text-[17px] font-bold text-white sm:text-lg">{naira(l.price)}</span>
                      {l.reviews > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[12px] text-muted">
                          <Star className="h-3.5 w-3.5 fill-[#F5B301] text-[#F5B301]" aria-hidden="true" /> {l.rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card mt-4 p-8 text-center text-muted">{open ? 'New stock is on the way. Check back soon.' : `${name} is taking a short break.`}</p>
        )}

        {items.length > 0 && (
          <Link href={L.products} className="btn theme-fixed mt-5 w-full py-4 text-base text-white shadow-lg hover:brightness-110" style={{ background: `linear-gradient(90deg, ${theme.via}, ${theme.to})` }}>
            Shop all {items.length} products <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        )}
      </section>

      {/* ── Trust strip ── */}
      <section aria-label="Why shop here" className="container-x pt-8">
        <ul className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-panel">
          {[
            { icon: Zap, title: 'Instant', text: 'delivery' },
            { icon: CreditCard, title: 'Card, transfer', text: 'or wallet' },
            { icon: ShieldCheck, title: 'Refund', text: 'if not as described' },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex flex-col items-center gap-1.5 px-2 py-4 text-center">
              <Icon className="h-5 w-5" style={{ color: theme.to }} aria-hidden="true" />
              <span className="text-[13px] font-semibold leading-tight text-white">{title}</span>
              <span className="text-[12px] leading-tight text-muted">{text}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Reviews (swipe on phones) ── */}
      {quotes.length > 0 && (
        <section aria-labelledby="reviews-h" className="pt-10">
          <div className="container-x flex items-center justify-between gap-3">
            <h2 id="reviews-h" className="font-display text-xl font-bold text-white sm:text-2xl">Customer reviews</h2>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-soft">
              <Star className="h-4 w-4 fill-[#F5B301] text-[#F5B301]" aria-hidden="true" /> {avg.toFixed(1)} · {reviews.length}
            </span>
          </div>
          <ul className="container-x mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
            {quotes.map((r) => (
              <li key={r.id} className="card flex w-[80%] shrink-0 snap-start flex-col gap-2 p-4 sm:w-[340px]">
                <span className="flex gap-0.5" aria-label={`${r.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} className={`h-4 w-4 ${i < r.rating ? 'fill-[#F5B301] text-[#F5B301]' : 'text-line2'}`} aria-hidden="true" />
                  ))}
                </span>
                <p className="line-clamp-4 flex-1 text-[15px] text-soft">“{r.comment}”</p>
                <p className="text-[13px] text-muted"><span className="font-semibold text-white">{reviewAuthor(r)}</span> · verified buyer</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── FAQ ── */}
      <section aria-labelledby="faq-h" className="container-x pt-10">
        <h2 id="faq-h" className="font-display text-xl font-bold text-white sm:text-2xl">Good to know</h2>
        <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-panel">
          {[
            { q: 'How do I buy?', a: 'Tap Shop now, pick a product, then pay by card, transfer, USSD or from your wallet. You’ll need a free account the first time.' },
            { q: 'How fast will I get it?', a: 'Instantly. As soon as your payment is confirmed, your login shows on your order.' },
            { q: 'Where do I see what I bought?', a: 'Tap My orders at the top. Everything you bought here is saved there.' },
            { q: 'What if something is wrong?', a: 'Report it from your order. If it isn’t as described, you get your money back to your wallet.' },
          ].map(({ q, a }) => (
            <details key={q} className="group px-4 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-white">
                {q}
                <ChevronDown className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="mt-2 text-[15px] text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── Closing ── */}
      <section className="container-x py-10">
        <div className="theme-fixed relative overflow-hidden rounded-3xl p-6 text-white sm:p-10" style={{ background: `linear-gradient(140deg, ${theme.from}, ${theme.via} 60%, ${theme.to})` }}>
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold">{session ? 'Ready when you are' : `New to ${name}?`}</h2>
              <p className="mt-1 text-white/80">{session ? `${items.length} products in stock, delivered instantly.` : 'Create a free account in under a minute and start shopping.'}</p>
            </div>
            <Link href={session ? L.products : L.signup()} className="btn shrink-0 bg-white px-6 py-3.5 font-semibold hover:bg-white/90" style={{ color: theme.ink }}>
              {session ? 'Shop now' : 'Create free account'} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
