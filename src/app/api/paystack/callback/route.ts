import { NextResponse, type NextRequest } from 'next/server';
import { confirmPaystackPayment } from '@/lib/checkout';
import { SITE_URL } from '@/lib/site';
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
  return NextResponse.redirect(`${SITE_URL}/dashboard/checkout/${id}${r.ok ? '?paid=1' : `?payerror=${encodeURIComponent(r.error)}`}`);
}
