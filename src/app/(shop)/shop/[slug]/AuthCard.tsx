import type { ReactNode } from 'react';
import { ShieldCheck, Zap, CreditCard } from 'lucide-react';
import type { Shop } from '@/lib/shop';
import { shopDisplayName } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';
import ShopLogo from './ShopLogo';

/** Shop-branded login / sign-up card with the seller's colours. */
export default function AuthCard({ shop, title, subtitle, children }: { shop: Shop; title: string; subtitle: string; children: ReactNode }) {
  const theme = shopTheme(shop.shopColor);
  const name = shopDisplayName(shop);
  return (
    <div className="container-x grid items-center gap-8 py-10 lg:grid-cols-2 lg:py-16">
      <section className="theme-fixed relative hidden overflow-hidden rounded-3xl p-10 text-white lg:block" style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.via} 55%, ${theme.to})` }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <ShopLogo shop={shop} className="relative h-16 w-16" text="text-3xl" />
        <h2 className="relative mt-6 font-display text-4xl font-bold leading-tight">{name}</h2>
        {shop.shopBio && <p className="relative mt-3 max-w-sm text-lg text-white/85">{shop.shopBio}</p>}
        <ul className="relative mt-8 space-y-4">
          {[
            { icon: Zap, text: 'Instant delivery after payment' },
            { icon: CreditCard, text: 'Pay by card, transfer, USSD or wallet' },
            { icon: ShieldCheck, text: 'Refund if it isn’t as described' },
          ].map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="font-medium">{text}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card mx-auto w-full max-w-md p-6 sm:p-8">
        <div className="flex items-center gap-3 lg:hidden">
          <ShopLogo shop={shop} className="h-11 w-11" text="text-xl" />
          <span className="font-display text-lg font-bold text-white">{name}</span>
        </div>
        <h1 className="mt-5 font-display text-[28px] font-bold leading-tight text-white lg:mt-0">{title}</h1>
        <p className="mt-1.5 text-muted">{subtitle}</p>
        {children}
      </section>
    </div>
  );
}
