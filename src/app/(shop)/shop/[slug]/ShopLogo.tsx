import type { Shop } from '@/lib/shop';
import { shopDisplayName } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';

/**
 * The seller's logo: their photo if they chose to show it,
 * otherwise a shopping bag in their colour with their first letter.
 */
export default function ShopLogo({ shop, className, text }: { shop: Shop; className: string; text: string }) {
  if (shop.avatarAt && shop.shopShowPhoto) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/avatars/${shop.id}?v=${shop.avatarAt.getTime()}`} alt="" className={`${className} shrink-0 rounded-2xl object-cover`} />;
  }
  const t = shopTheme(shop.shopColor);
  return (
    <span className={`theme-fixed relative ${className} flex shrink-0 items-end justify-center`} aria-hidden="true">
      {/* bag handle */}
      <span className="absolute left-1/2 top-0 h-[38%] w-[46%] -translate-x-1/2 rounded-t-full border-[3px] border-b-0" style={{ borderColor: t.to }} />
      {/* bag body */}
      <span
        className={`flex h-[78%] w-full items-center justify-center rounded-b-xl rounded-t-md font-display font-extrabold text-white shadow-lg ${text}`}
        style={{ background: `linear-gradient(160deg, ${t.to}, ${t.via})`, boxShadow: `0 6px 18px ${t.to}55` }}
      >
        {shopDisplayName(shop).slice(0, 1).toUpperCase()}
      </span>
    </span>
  );
}
