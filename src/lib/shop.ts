import { cache } from 'react';
import { prisma } from './db';

/** A seller's shop by its link name. Cached per request (the layout and page both ask). */
export const getShop = cache(async (slug: string) =>
  prisma.user.findFirst({
    where: { shopSlug: slug.toLowerCase(), accountType: 'SELLER', banned: false },
    select: {
      id: true, name: true, shopName: true, shopBio: true, shopSlug: true, shopColor: true, shopShowPhoto: true,
      avatarAt: true, referralCode: true, sellerUntil: true, createdAt: true,
    },
  }),
);

export type Shop = NonNullable<Awaited<ReturnType<typeof getShop>>>;

export const shopDisplayName = (s: { shopName: string | null; name: string }) => s.shopName || s.name;
export const shopIsOpen = (s: { sellerUntil: Date | null }) => Boolean(s.sellerUntil && s.sellerUntil > new Date());

/** Links inside a shop website */
export function shopLinks(slug: string) {
  const base = `/shop/${slug}`;
  return {
    home: base,
    products: `${base}/products`,
    orders: `${base}/orders`,
    product: (id: string) => `${base}/p/${id}`,
    checkout: (id: string) => `${base}/checkout/${id}`,
    login: (next = `${base}/products`) => `${base}/login?next=${encodeURIComponent(next)}`,
    signup: (next = `${base}/products`) => `${base}/signup?next=${encodeURIComponent(next)}`,
  };
}
