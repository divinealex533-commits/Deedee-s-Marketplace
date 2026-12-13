'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  CircleHelp, Trophy, LayoutDashboard, LayoutGrid, LifeBuoy, LogIn, Menu, MessageCircle, Send, Sparkles, Store, UserPlus, X,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { site, supportLink, telegramChannelLink } from '@/lib/site';

const LINKS = [
  { href: '/giveaway', label: 'Giveaway: win an iPhone 15', note: 'Refer friends, top 3 win', icon: Trophy },
  { href: '/#how', label: 'How it works', note: '3 steps to your login', icon: Sparkles },
  { href: '/#stock', label: 'Categories', note: 'Instagram, TikTok, Gmail…', icon: LayoutGrid },
  { href: '/#sell', label: 'Become a seller', note: 'Open your own shop', icon: Store },
  { href: '/#faq', label: 'FAQ', note: 'Common questions', icon: CircleHelp },
  { href: '/#support', label: 'Help & contact', note: 'Telegram support, email', icon: LifeBuoy },
];

/** Phone menu: closes on tap, outside tap or Escape. */
export default function MobileMenu({ dashboard }: { dashboard: string | null }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={box} className="relative md:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? 'Close menu' : 'Open menu'}
        className={`flex h-11 w-11 items-center justify-center rounded-xl border transition ${open ? 'border-accent bg-accent/15 text-white' : 'border-line2 text-soft'}`}
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>

      {open && (
        <div id="mobile-menu" className="absolute right-0 top-14 w-[min(320px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-line2 bg-panel shadow-2xl shadow-black/60">
          <nav aria-label="Menu" className="p-2">
            {LINKS.map(({ href, label, note, icon: Icon }) => (
              <Link key={href} href={href} onClick={close} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-panel2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-text"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-white">{label}</span>
                  <span className="block truncate text-[13px] text-muted">{note}</span>
                </span>
              </Link>
            ))}
          </nav>

          <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
            <a href={supportLink('Hello, I have a question about DeeDee’s Marketplace')} target="_blank" rel="noopener noreferrer" onClick={close} className="flex items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-3 py-2.5 text-sm font-semibold text-white">
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> Support
            </a>
            <a href={telegramChannelLink} target="_blank" rel="noopener noreferrer" onClick={close} className="flex items-center justify-center gap-2 rounded-xl border border-[#229ED9] px-3 py-2.5 text-sm font-semibold text-white">
              <Send className="h-4 w-4" aria-hidden="true" /> Channel
            </a>
            <p className="col-span-2 text-center text-[12px] text-muted">Telegram: @{site.telegram} · @{site.telegramChannel}</p>
          </div>

          <div className="border-t border-line p-2"><ThemeToggle variant="row" /></div>

          <div className="space-y-2 border-t border-line bg-panel2/60 p-3">
            {dashboard ? (
              <Link href={dashboard} onClick={close} className="btn btn-primary w-full"><LayoutDashboard className="h-4 w-4" aria-hidden="true" /> My dashboard</Link>
            ) : (
              <>
                <Link href="/signup" onClick={close} className="btn btn-primary w-full"><UserPlus className="h-4 w-4" aria-hidden="true" /> Create free account</Link>
                <Link href="/login" onClick={close} className="btn btn-ghost w-full"><LogIn className="h-4 w-4" aria-hidden="true" /> Log in</Link>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
