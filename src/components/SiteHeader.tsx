import Link from 'next/link';
import { LayoutDashboard } from 'lucide-react';
import MobileMenu from './MobileMenu';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import { getSession } from '@/lib/auth';

const links = [
  { href: '/giveaway', label: '🏆 Giveaway' },
  { href: '/#how', label: 'How it works' },
  { href: '/#stock', label: 'Categories' },
  { href: '/#faq', label: 'FAQ' },
  { href: '/#sell', label: 'Sell' },
  { href: '/#support', label: 'Help' },
];

export default async function SiteHeader() {
  const session = await getSession();
  const dash = session?.role === 'ADMIN' ? '/admin' : '/dashboard';

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/75 backdrop-blur-xl">
      <nav aria-label="Main" className="container-x flex h-[68px] items-center justify-between gap-6">
        <Logo />

        <div className="hidden items-center gap-1 text-[15px] font-medium md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-soft transition hover:bg-panel hover:text-white">
              {l.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:flex"><ThemeToggle /></span>
          {session ? (
            <Link href={dash} className="btn btn-primary whitespace-nowrap px-4 sm:px-5"><LayoutDashboard className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">My dashboard</span><span className="sm:hidden">Dashboard</span></Link>
          ) : (
            <>
              <Link href="/login" className="btn hidden text-soft hover:text-white sm:inline-flex">Log in</Link>
              <Link href="/signup" className="btn btn-primary whitespace-nowrap px-4 shadow-lg shadow-accent/30 sm:px-5">Get started</Link>
            </>
          )}

          <MobileMenu dashboard={session ? dash : null} />
        </div>
      </nav>
    </header>
  );
}
