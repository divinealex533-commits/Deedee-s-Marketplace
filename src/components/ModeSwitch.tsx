import Link from 'next/link';
import { ArrowRight, ShoppingBag, Store } from 'lucide-react';
import { switchMode } from '@/app/actions/mode';
import type { Mode } from '@/lib/mode';

/**
 * Sellers: a Buyer / Seller toggle.
 * Buyers: a "Switch to seller" card that opens the seller sign-up.
 */
export default function ModeSwitch({ isSeller, mode }: { isSeller: boolean; mode: Mode }) {
  if (!isSeller) {
    return (
      <Link href="/dashboard/seller" className="group flex items-center gap-3 rounded-2xl border border-line bg-panel p-3 pr-4 transition hover:border-accent">
        <span className="theme-fixed flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#B45309] text-white"><Store className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-white">Switch to seller</span>
          <span className="block truncate text-[13px] text-muted">Open your own shop and sell to customers</span>
        </span>
        <ArrowRight className="h-5 w-5 shrink-0 text-accent-text transition group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    );
  }
  const opt = (m: Mode, label: string, Icon: typeof Store) => {
    const on = mode === m;
    return (
      <form action={switchMode} className="flex-1">
        <input type="hidden" name="mode" value={m} />
        <button
          type="submit"
          disabled={on}
          aria-pressed={on}
          className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${on ? 'bg-accent text-white shadow-lg shadow-accent/30' : 'text-soft hover:text-white'}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" /> {label}
        </button>
      </form>
    );
  };
  return (
    <div role="group" aria-label="Account mode" className="flex gap-1 rounded-2xl border border-line bg-panel p-1">
      {opt('buyer', 'Buyer', ShoppingBag)}
      {opt('seller', 'Seller', Store)}
    </div>
  );
}
