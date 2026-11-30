import { NextResponse, type NextRequest } from 'next/server';
import { confirmPaystackPayment } from '@/lib/checkout';
import { validWebhook } from '@/lib/paystack';

export const dynamic = 'force-dynamic';

/** Paystack tells us about successful payments here too (in case the customer closed the page). */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!validWebhook(raw, req.headers.get('x-paystack-signature'))) return new NextResponse('Invalid signature', { status: 401 });
  let event: { event?: string; data?: { reference?: string } } = {};
  try {
    event = JSON.parse(raw);
  } catch {
    return new NextResponse('Bad JSON', { status: 400 });
  }
  if (event.event === 'charge.success' && event.data?.reference) {
    await confirmPaystackPayment(event.data.reference).catch((e) => console.error('[paystack webhook]', e));
  }
  return NextResponse.json({ received: true });
}
