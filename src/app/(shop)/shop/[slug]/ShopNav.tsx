'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Shop menu: Home, Products, About, Reviews, Contact (+ My orders on phones). */
export default function ShopNav({ base, accent, variant }: { base: string; accent: string; variant: 'top' | 'bar' }) {
  const path = usePathname() ?? '';
  const tabs = [
    { href: base, label: 'Home', on: path === base },
    { href: `${base}/products`, label: 'Products', on: path.startsWith(`${base}/products`) || path.startsWith(`${base}/p/`) },
    { href: `${base}#about`, label: 'About', on: false },
    { href: `${base}#reviews`, label: 'Reviews', on: false },
    { href: `${base}#contact`, label: 'Contact', on: false },
    ...(variant === 'bar' ? [{ href: `${base}/orders`, label: 'My orders', on: path.startsWith(`${base}/orders`) || path.startsWith(`${base}/checkout`) }] : []),
  ];
  return (
    <nav
      aria-label="Shop"
      className={variant === 'top' ? 'hidden items-center gap-1 lg:flex' : 'flex gap-1.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none] lg:hidden'}
    >
      {tabs.map(({ href, label, on }) => (
        <Link
          key={label}
          href={href}
          aria-current={on ? 'page' : undefined}
          className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold transition ${on ? 'text-white shadow-md' : 'text-[#1B1640] hover:bg-[#F1EEFF]'}`}
          style={on ? { background: accent } : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
