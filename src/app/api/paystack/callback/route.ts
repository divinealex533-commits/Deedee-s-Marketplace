import { NextResponse, type NextRequest } from 'next/server';
import { confirmPaystackPayment } from '@/lib/checkout';
import { SITE_URL } from '@/lib/site';
import { prisma } from '@/lib/db';
import { confirmTopup, isTopupRef } from '@/lib/topup';

export const dynamic = 'force-dynamic';

/** Paystack sends the customer back here after paying. */
export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get('reference') || req.nextUrl.searchParams.get('trxref') || '';
  if (!ref) return NextResponse.redirect(`${SITE_URL}/dashboard/orders`);
  if (isTopupRef(ref)) {
    const t = await confirmTopup(ref);
    return NextResponse.redirect(`${SITE_URL}/dashboard/wallet${t.ok ? `?funded=${t.amount}` : `?payerror=${encodeURIComponent(t.error)}`}`);
  }
  const r = await confirmPaystackPayment(ref);
  const id = r.checkoutId;
  if (!id) return NextResponse.redirect(`${SITE_URL}/dashboard/orders`);
  // Bought from a seller's shop website: go back to the shop's checkout page
  const c = await prisma.checkout.findUnique({ where: { id }, select: { shopSlug: true } });
  const page = c?.shopSlug ? `/shop/${c.shopSlug}/checkout/${id}` : `/dashboard/checkout/${id}`;
  return NextResponse.redirect(`${SITE_URL}${page}${r.ok ? '?paid=1' : `?payerror=${encodeURIComponent(r.error)}`}`);
}
