import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/db';
import { shopTheme } from '@/lib/shopTheme';
import { isProhibitedListing } from '@/lib/listingPolicy';

// The preview picture shown when a seller shares their shop link on WhatsApp, X, Facebook, etc.
export const alt = 'Shop preview';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function ShopImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const shop = await prisma.user
    .findFirst({
      where: { shopSlug: slug.toLowerCase(), accountType: 'SELLER', banned: false },
      select: { id: true, name: true, shopName: true, shopBio: true, shopColor: true, sellerUntil: true },
    })
    .catch(() => null);
  const name = shop ? shop.shopName || shop.name : 'Shop';
  const t = shopTheme(shop?.shopColor);
  const open = Boolean(shop?.sellerUntil && shop.sellerUntil > new Date());
  const [products, sold] = shop
    ? await Promise.all([
        prisma.listing.findMany({ where: { sellerId: shop.id, active: true, credentials: { some: { status: 'AVAILABLE' } } }, select: { title: true, description: true, platform: true } }).then((l) => l.filter((x) => !isProhibitedListing(x)).length),
        prisma.order.count({ where: { listing: { sellerId: shop.id }, status: { not: 'REFUNDED' } } }),
      ]).catch(() => [0, 0])
    : [0, 0];
  const bio = (shop?.shopBio || 'Pay safely and get your login instantly.').slice(0, 110);
  const pill = { display: 'flex', alignItems: 'center', padding: '12px 26px', borderRadius: 999, background: 'rgba(255,255,255,0.16)', fontSize: 30, fontWeight: 700 } as const;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background: `linear-gradient(135deg, ${t.from} 0%, ${t.via} 55%, ${t.to} 100%)`,
          color: 'white',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
          <div
            style={{
              width: 150,
              height: 150,
              borderRadius: 40,
              background: 'white',
              color: t.ink,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 90,
              fontWeight: 800,
            }}
          >
            {name.slice(0, 1).toUpperCase()}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: name.length > 18 ? 64 : 84, fontWeight: 800, lineHeight: 1.05 }}>{name}</div>
            {open && <div style={{ fontSize: 30, fontWeight: 700, opacity: 0.9 }}>Verified seller</div>}
          </div>
        </div>
        <div style={{ fontSize: 40, lineHeight: 1.3, opacity: 0.92, display: 'flex' }}>{bio}</div>
        <div style={{ display: 'flex', gap: 18 }}>
          <div style={pill}>{products} products</div>
          {sold > 0 && <div style={pill}>{sold} sold</div>}
          <div style={pill}>Instant delivery</div>
        </div>
      </div>
    ),
    size,
  );
}
