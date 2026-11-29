'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Package, ShoppingBag, UserRound, Wallet } from 'lucide-react';

const ITEMS = [
  { href: '/dashboard', label: 'Home', icon: Home, exact: true },
  { href: '/dashboard/marketplace', label: 'Shop', icon: ShoppingBag },
  { href: '/dashboard/orders', label: 'Orders', icon: Package },
  { href: '/dashboard/wallet', label: 'Wallet', icon: Wallet },
  { href: '/dashboard/settings', label: 'Me', icon: UserRound },
];

/** Phone-only tab bar at the bottom of the customer dashboard. */
export default function BottomNav({ home = '/dashboard' }: { home?: string }) {
  const path = usePathname();
  const items = ITEMS.map((i) => (i.label === 'Home' ? { ...i, href: home } : i));
  return (
    <>
      <div aria-hidden="true" className="h-16 lg:hidden" />
      <nav aria-label="Dashboard" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden print:hidden">
        {items.map(({ href, label, icon: Icon, exact }) => {
          const on = exact || href === home ? path === href : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition ${on ? 'text-accent-text' : 'text-muted hover:text-white'}`}
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.4 : 2} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
