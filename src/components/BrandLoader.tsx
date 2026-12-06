'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Brand loading screen with the DeeDee's logo.
 * - "boot": shown when someone first opens the site (once per visit), until the page is ready.
 * - "nav": shown when they tap a link to another page, until that page appears.
 */
type Phase = 'boot' | 'nav' | 'off';

const MIN_BOOT_MS = 1100;
const NAV_DELAY_MS = 120; // don't flash for pages that open instantly
const MAX_SHOW_MS = 9000; // never get stuck

export default function BrandLoader() {
  const [phase, setPhase] = useState<Phase>('boot');
  const pathname = usePathname();
  const navTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const safety = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // First open: hide once the page has loaded (and the logo has shown for a moment)
  useEffect(() => {
    const seen = document.documentElement.classList.contains('dd-seen');
    if (seen) {
      setPhase('off');
      return;
    }
    const start = performance.now();
    const done = () => {
      const wait = Math.max(0, MIN_BOOT_MS - (performance.now() - start));
      setTimeout(() => {
        setPhase((p) => (p === 'boot' ? 'off' : p));
        try { sessionStorage.setItem('dd-seen', '1'); } catch { /* private mode */ }
      }, wait);
    };
    if (document.readyState === 'complete') done();
    else window.addEventListener('load', done, { once: true });
    const t = setTimeout(done, 4000);
    return () => { window.removeEventListener('load', done); clearTimeout(t); };
  }, []);

  // Page changed: hide the navigation loader
  useEffect(() => {
    clearTimeout(navTimer.current);
    clearTimeout(safety.current);
    setPhase((p) => (p === 'nav' ? 'off' : p));
  }, [pathname]);

  // Tapping a link to another page on this site: show the logo while it loads
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || !a.href || a.target === '_blank' || a.hasAttribute('download')) return;
      let url: URL;
      try { url = new URL(a.href, location.href); } catch { return; }
      if (url.origin !== location.origin) return;
      if (url.pathname.startsWith('/api/')) return;
      if (url.pathname === location.pathname) return; // same page (hash or filter change)
      clearTimeout(navTimer.current);
      clearTimeout(safety.current);
      navTimer.current = setTimeout(() => setPhase((p) => (p === 'off' ? 'nav' : p)), NAV_DELAY_MS);
      safety.current = setTimeout(() => setPhase((p) => (p === 'nav' ? 'off' : p)), MAX_SHOW_MS);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  return (
    <div
      className="dd-splash"
      data-boot={phase === 'boot' ? '' : undefined}
      data-hide={phase === 'off' ? '1' : undefined}
      role="status"
      aria-live="polite"
      aria-hidden={phase === 'off'}
    >
      <div aria-hidden="true" className="dd-splash-glow" />
      <svg className="dd-splash-mark" viewBox="0 0 120 132" role="img" aria-label="DeeDee’s Marketplace">
        <defs>
          <linearGradient id="dd-bag" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8B5CF6" />
            <stop offset="1" stopColor="#4C1D95" />
          </linearGradient>
        </defs>
        {/* handle */}
        <path d="M38 44V34a22 22 0 0 1 44 0v10" fill="none" stroke="#39D214" strokeWidth="9" strokeLinecap="round" />
        {/* bag */}
        <rect x="14" y="40" width="92" height="86" rx="18" fill="url(#dd-bag)" />
        <rect x="14" y="40" width="92" height="22" rx="11" fill="#fff" opacity=".12" />
        {/* D */}
        <path d="M44 62h16c15 0 24 9 24 22s-9 22-24 22H44z M56 73v22h4c7.5 0 12-4.2 12-11s-4.5-11-12-11z" fill="#fff" fillRule="evenodd" />
        {/* swoosh */}
        <path d="M4 112c30 14 80 14 112-8" fill="none" stroke="#39D214" strokeWidth="6" strokeLinecap="round" />
      </svg>
      <p className="dd-splash-name">DeeDee’s<span>Marketplace</span></p>
      <div aria-hidden="true" className="dd-splash-track"><span /></div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
