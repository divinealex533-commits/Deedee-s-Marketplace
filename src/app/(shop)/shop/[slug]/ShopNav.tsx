'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Package, Receipt } from 'lucide-react';

/** Shop tabs: Home, Products, My orders. Highlights the current page. */
export default function ShopNav({ base, accent, variant }: { base: string; accent: string; variant: 'top' | 'bar' }) {
  const path = usePathname() ?? '';
  const tabs = [
    { href: base, label: 'Home', icon: Home, on: path === base },
    { href: `${base}/products`, label: 'Products', icon: Package, on: path.startsWith(`${base}/products`) || path.startsWith(`${base}/p/`) },
    { href: `${base}/orders`, label: 'My orders', icon: Receipt, on: path.startsWith(`${base}/orders`) || path.startsWith(`${base}/checkout`) },
  ];
  if (variant === 'top') {
    return (
      <nav aria-label="Shop" className="hidden items-center gap-1 md:flex">
        {tabs.map(({ href, label, on }) => (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${on ? 'text-white' : 'text-muted hover:text-white'}`} style={on ? { background: `${accent}33` } : undefined}>
            {label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Shop" className="grid grid-cols-3 border-t border-line md:hidden">
      {tabs.map(({ href, label, icon: Icon, on }) => (
        <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`flex items-center justify-center gap-1.5 py-2.5 text-[13px] font-semibold transition ${on ? 'text-white' : 'text-muted'}`} style={on ? { boxShadow: `inset 0 -2px 0 ${accent}` } : undefined}>
          <Icon className="h-4 w-4" aria-hidden="true" /> {label}
        </Link>
      ))}
    </nav>
  );
}
