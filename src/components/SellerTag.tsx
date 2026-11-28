import { BadgeCheck, Store } from 'lucide-react';

/** Who sells a listing: the shop itself (Admin) or a seller, by name. */
export default function SellerTag({ seller, className = '' }: { seller?: string | null; className?: string }) {
  return seller ? (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-success/30 bg-[#0F3B2C]/80 px-2.5 py-1 text-[12px] font-semibold text-success ${className}`}>
      <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> <span className="truncate">Seller: {seller}</span>
    </span>
  ) : (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-2.5 py-1 text-[12px] font-semibold text-accent-text ${className}`}>
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Admin
    </span>
  );
}
