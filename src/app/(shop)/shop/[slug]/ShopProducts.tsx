'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Flame, PackageOpen, Search, Star, X } from 'lucide-react';
import ListingImage from '@/components/ListingImage';
import { PlatformBadge, PlatformTile } from '@/components/PlatformIcon';

export type ShopItem = {
  id: string;
  title: string;
  platform: string;
  price: number; // kobo
  imageAt: number | null;
  description: string | null;
  stock: number;
  sold: number;
  rating: number;
  reviews: number;
  createdAt: number;
};

type Sort = 'popular' | 'new' | 'low' | 'high';

const naira = (kobo: number) => '₦' + (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });

export default function ShopProducts({ items, buyBase, loggedIn, accent, initialQuery = '' }: { items: ShopItem[]; buyBase: string; loggedIn: boolean; accent: string; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const [platform, setPlatform] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('popular');

  const platforms = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.platform, (m.get(i.platform) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  // The top sellers (with at least one sale) get a "Bestseller" tag
  const best = useMemo(() => new Set([...items].filter((i) => i.sold > 0).sort((a, b) => b.sold - a.sold).slice(0, 3).map((i) => i.id)), [items]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = items.filter(
      (i) => (!platform || i.platform === platform) && words.every((w) => `${i.title} ${i.platform} ${i.description ?? ''}`.toLowerCase().includes(w)),
    );
    const by: Record<Sort, (a: ShopItem, b: ShopItem) => number> = {
      popular: (a, b) => b.sold - a.sold || b.createdAt - a.createdAt,
      new: (a, b) => b.createdAt - a.createdAt,
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
    };
    return list.sort(by[sort]);
  }, [items, q, platform, sort]);

  const href = (id: string) => (loggedIn ? `${buyBase}${id}` : `/login?next=${encodeURIComponent(`${buyBase}${id}`)}`);
  const chip = (active: boolean) =>
    `inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition ${active ? 'border-transparent text-white' : 'border-line2 bg-panel text-soft hover:border-accent'}`;

  return (
    <div>
      {/* Search + sort */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search this shop</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search this shop…"
            className="input !pl-11 !pr-10"
            type="search"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-white">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </label>
        <label className="sm:w-52">
          <span className="sr-only">Sort products</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="input">
            <option value="popular">Most popular</option>
            <option value="new">Newest first</option>
            <option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option>
          </select>
        </label>
      </div>

      {/* Platform chips */}
      {platforms.length > 1 && (
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <button type="button" onClick={() => setPlatform(null)} className={chip(!platform)} style={!platform ? { background: accent } : undefined}>
            All <span className="opacity-75">{items.length}</span>
          </button>
          {platforms.map(([p, n]) => (
            <button key={p} type="button" onClick={() => setPlatform(platform === p ? null : p)} className={chip(platform === p)} style={platform === p ? { background: accent } : undefined}>
              <PlatformTile platform={p} size={20} /> {p} <span className="opacity-75">{n}</span>
            </button>
          ))}
        </div>
      )}

      <p className="mt-4 text-sm text-muted" aria-live="polite">
        {shown.length === items.length ? `${items.length} product${items.length === 1 ? '' : 's'}` : `${shown.length} of ${items.length} products`}
      </p>

      {shown.length ? (
        <ul className="mt-3 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((l) => (
            <li key={l.id} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-line2">
              <div className="relative">
                <ListingImage id={l.id} imageAt={l.imageAt ? new Date(l.imageAt) : null} platform={l.platform} title={l.title} className="aspect-[16/9]" />
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                  {best.has(l.id) && (
                    <span className="theme-fixed inline-flex items-center gap-1 rounded-full bg-[#F07B1D] px-2.5 py-1 text-[12px] font-bold text-white shadow">
                      <Flame className="h-3.5 w-3.5" aria-hidden="true" /> Bestseller
                    </span>
                  )}
                  {l.stock <= 3 && (
                    <span className="theme-fixed rounded-full bg-black/70 px-2.5 py-1 text-[12px] font-bold text-white">Only {l.stock} left</span>
                  )}
                </div>
              </div>
              <div className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <PlatformBadge platform={l.platform} />
                  {l.reviews > 0 && (
                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-soft">
                      <Star className="h-4 w-4 fill-[#F5B301] text-[#F5B301]" aria-hidden="true" /> {l.rating.toFixed(1)} <span className="font-normal text-muted">({l.reviews})</span>
                    </span>
                  )}
                </div>
                <h3 className="line-clamp-2 font-semibold leading-snug text-white">{l.title}</h3>
                {l.description && <p className="line-clamp-2 text-sm text-muted">{l.description}</p>}
                <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                  <span>
                    <span className="block font-display text-2xl font-bold text-white">{naira(l.price)}</span>
                    <span className="text-[13px] text-success">
                      {l.stock} in stock{l.sold > 0 ? <span className="text-muted"> · {l.sold} sold</span> : null}
                    </span>
                  </span>
                  <Link href={href(l.id)} className="btn theme-fixed text-white hover:brightness-110" style={{ background: accent }}>
                    Buy now
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card mt-4 flex flex-col items-center p-10 text-center">
          <PackageOpen className="h-10 w-10 text-muted" aria-hidden="true" />
          <p className="mt-3 font-semibold text-white">Nothing matches that</p>
          <button type="button" onClick={() => { setQ(''); setPlatform(null); }} className="btn btn-ghost mt-4">Show all products</button>
        </div>
      )}
    </div>
  );
}
