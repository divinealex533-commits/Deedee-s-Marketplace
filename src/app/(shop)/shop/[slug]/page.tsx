import type { CSSProperties } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Check, ChevronDown, CreditCard, Gem, Headphones, Heart, Send, ShieldCheck, ShoppingCart, Sparkle, Star, Zap } from 'lucide-react';
import { SiWhatsapp } from 'react-icons/si';
import { getSession } from '@/lib/auth';
import { naira } from '@/lib/format';
import { SITE_URL, telegramLink, whatsappLink } from '@/lib/site';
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
      {/* ── Hero ── */}
      <section className="theme-fixed relative overflow-hidden text-white" style={{ background: `linear-gradient(120deg, ${theme.from} 0%, ${theme.via} 55%, ${theme.to} 100%)` }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-10 h-96 w-96 rounded-full blur-3xl" style={{ background: `${theme.to}88` }} />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-[140%] -translate-x-1/2 rounded-[50%] bg-white/5" />
        <div className="container-x relative grid items-center gap-6 py-10 md:grid-cols-[1.1fr_1fr] md:py-16">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#22C55E] px-3 py-1 text-[13px] font-bold text-white shadow-md">
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> {open ? 'Verified Seller' : 'Back soon'}
            </span>
            <h1 className="mt-4 font-display font-extrabold leading-[1.02] tracking-tight">
              <span className="block text-[clamp(30px,6vw,52px)]">Welcome to</span>
              <span className="mt-1 flex items-center gap-3 text-[clamp(40px,9vw,76px)]">
                <span className="min-w-0 break-words">{name}</span>
                {open && (
                  <span className="flex h-[0.62em] w-[0.62em] shrink-0 items-center justify-center rounded-full shadow-lg" style={{ background: theme.to }}>
                    <Check className="h-1/2 w-1/2" strokeWidth={3.5} aria-label="Verified" />
                  </span>
                )}
              </span>
            </h1>
            <p className="mt-4 max-w-lg text-[clamp(17px,2.2vw,22px)] font-semibold leading-snug text-white/95">
              Your <span className="text-[#C9BDFF]">one-stop shop</span> for quality products at the best prices!
            </p>
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[14px] font-medium text-white/90">
              <li className="flex items-center gap-2"><Gem className="h-4 w-4" aria-hidden="true" /> Premium Quality</li>
              <li className="flex items-center gap-2"><Zap className="h-4 w-4" aria-hidden="true" /> Great Prices</li>
              <li className="flex items-center gap-2"><Headphones className="h-4 w-4" aria-hidden="true" /> Reliable Support</li>
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href={L.products} className="inline-flex items-center gap-2.5 rounded-full px-7 py-4 text-base font-bold text-white shadow-xl transition hover:brightness-110" style={{ background: `linear-gradient(90deg, ${theme.to}, ${theme.via})`, boxShadow: `0 12px 28px ${theme.from}aa` }}>
                <ShoppingCart className="h-5 w-5" aria-hidden="true" /> Shop Now <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
              <a href={share} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-4 text-sm font-semibold text-white hover:bg-white/20">
                <SiWhatsapp className="h-4 w-4" aria-hidden="true" /> Share
              </a>
            </div>
          </div>

          {/* Art: cart + shop bag */}
          <div aria-hidden="true" className="relative mx-auto h-[250px] w-full max-w-[420px] sm:h-[320px] md:h-[380px]">
            <span className="absolute left-[6%] top-[8%] h-2 w-9 -rotate-[35deg] rounded-full bg-white/40" />
            <span className="absolute left-[14%] top-[3%] h-2 w-6 -rotate-[60deg] rounded-full bg-white/30" />
            <Sparkle className="absolute right-[34%] top-[6%] h-6 w-6 fill-white text-white opacity-80" />
            <Sparkle className="absolute bottom-[30%] right-[1%] h-5 w-5 fill-white text-white opacity-70" />
            <span className="dd-bob absolute right-[2%] top-[2%] flex h-14 w-14 items-center justify-center rounded-2xl shadow-xl" style={{ background: `linear-gradient(140deg, ${theme.to}, ${theme.via})`, '--r': '12deg' } as CSSProperties}>
              <Heart className="h-7 w-7 fill-white text-white" />
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/shop/hero-cart.webp"
              alt=""
              className="absolute bottom-[4%] left-0 w-[64%] drop-shadow-2xl"
              style={{ WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 58%, transparent 74%)', maskImage: 'radial-gradient(circle at 50% 50%, black 58%, transparent 74%)' }}
            />
            {/* Bag with the shop's letter */}
            <div className="absolute bottom-[10%] right-[6%] w-[42%]">
              <div className="mx-auto h-12 w-[52%] rounded-t-full border-[7px] border-b-0" style={{ borderColor: `${theme.to}` }} />
              <div className="-mt-1 flex aspect-[5/6] items-center justify-center rounded-b-3xl rounded-t-xl font-display text-[clamp(56px,10vw,96px)] font-extrabold text-white shadow-2xl" style={{ background: `linear-gradient(150deg, ${theme.to}, ${theme.via})` }}>
                {name.slice(0, 1).toUpperCase()}
              </div>
            </div>
            <span className="absolute bottom-0 right-0 flex -rotate-6 items-center gap-2 rounded-2xl px-4 py-2.5 text-white shadow-2xl ring-1 ring-white/20" style={{ background: `linear-gradient(140deg, ${theme.to}, ${theme.via})` }}>
              <Heart className="h-6 w-6 shrink-0 fill-white text-white" />
              <span className="font-display text-[15px] font-bold leading-tight">Shop Smart<br />Shop {name.length > 14 ? name.slice(0, 14) + '…' : name}</span>
            </span>
          </div>
        </div>
      </section>

      {/* ── Quick numbers ── */}
      <div className="container-x relative -mt-6">
        <dl className="mx-auto grid max-w-3xl grid-cols-3 divide-x divide-line rounded-2xl border border-line2 bg-panel shadow-2xl shadow-black/40">
          {stats.map((st) => (
            <div key={st.label} className="px-2 py-4 text-center">
              <dd className="font-display text-xl font-bold text-white sm:text-2xl">{st.value}</dd>
              <dt className="mt-0.5 text-[12px] text-muted sm:text-[13px]">{st.label}</dt>
            </div>
          ))}
        </dl>
      </div>

      {/* ── Featured (up to 8) ── */}
      <section aria-labelledby="feat-h" className="container-x pt-10">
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

      {/* ── About ── */}
      <section id="about" aria-labelledby="about-h" className="container-x scroll-mt-36 pt-12">
        <div className="card flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <ShopLogo shop={shop} className="h-20 w-20" text="text-4xl" />
          <div className="min-w-0 flex-1">
            <h2 id="about-h" className="font-display text-xl font-bold text-white sm:text-2xl">About {name}</h2>
            <p className="mt-2 text-soft">{shop.shopBio || `${name} sells quality products with instant delivery.`}</p>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <span>{open ? '✓ Verified seller' : 'On a short break'}</span>
              <span>Selling since {since}</span>
              <span>{sold.toLocaleString()} sold</span>
              {customers > 0 && <span>{customers.toLocaleString()} customer{customers === 1 ? '' : 's'}</span>}
            </p>
          </div>
        </div>
      </section>

      {/* ── Reviews (swipe on phones) ── */}
      <section id="reviews" aria-labelledby="reviews-h" className="scroll-mt-36 pt-12">
          <div className="container-x flex items-center justify-between gap-3">
            <h2 id="reviews-h" className="font-display text-xl font-bold text-white sm:text-2xl">Customer reviews</h2>
            {reviews.length > 0 && (
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-soft">
                <Star className="h-4 w-4 fill-[#F5B301] text-[#F5B301]" aria-hidden="true" /> {avg.toFixed(1)} · {reviews.length}
              </span>
            )}
          </div>
          {quotes.length > 0 ? (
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
          ) : (
            <p className="container-x mt-3 text-muted">No reviews yet. Buyers can rate their order after they buy.</p>
          )}
        </section>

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

      {/* ── Contact ── */}
      <section id="contact" aria-labelledby="contact-h" className="container-x scroll-mt-36 pt-12">
        <h2 id="contact-h" className="font-display text-xl font-bold text-white sm:text-2xl">Contact &amp; support</h2>
        <p className="mt-1 text-muted">Questions about a product or an order? Support replies fast, any time.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <a href={whatsappLink(`Hi, I have a question about ${name}`)} target="_blank" rel="noopener noreferrer" className="card flex items-center gap-3 p-4 transition hover:border-line2">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-whatsapp text-white"><SiWhatsapp className="h-5 w-5" aria-hidden="true" /></span>
            <span><span className="block font-semibold text-white">WhatsApp</span><span className="text-sm text-muted">Chat with support</span></span>
          </a>
          <a href={telegramLink} target="_blank" rel="noopener noreferrer" className="card flex items-center gap-3 p-4 transition hover:border-line2">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#229ED9] text-white"><Send className="h-5 w-5" aria-hidden="true" /></span>
            <span><span className="block font-semibold text-white">Telegram</span><span className="text-sm text-muted">Message support</span></span>
          </a>
          <Link href={L.orders} className="card flex items-center gap-3 p-4 transition hover:border-line2">
            <span className="theme-fixed flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ background: theme.to }}><ShoppingCart className="h-5 w-5" aria-hidden="true" /></span>
            <span><span className="block font-semibold text-white">My orders</span><span className="text-sm text-muted">Report a problem with an order</span></span>
          </Link>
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
