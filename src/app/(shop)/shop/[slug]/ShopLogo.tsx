import type { Shop } from '@/lib/shop';
import { shopDisplayName } from '@/lib/shop';
import { shopTheme } from '@/lib/shopTheme';

/** The seller's logo: their photo if they chose to show it, else their first letter on their colour. */
export default function ShopLogo({ shop, className, text }: { shop: Shop; className: string; text: string }) {
  if (shop.avatarAt && shop.shopShowPhoto) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/avatars/${shop.id}?v=${shop.avatarAt.getTime()}`} alt="" className={`${className} shrink-0 rounded-2xl object-cover`} />;
  }
  const t = shopTheme(shop.shopColor);
  return (
    <span
      className={`theme-fixed ${className} flex shrink-0 items-center justify-center rounded-2xl font-display font-bold text-white ${text}`}
      style={{ background: `linear-gradient(135deg, ${t.via}, ${t.to})` }}
    >
      {shopDisplayName(shop).slice(0, 1).toUpperCase()}
    </span>
  );
}
