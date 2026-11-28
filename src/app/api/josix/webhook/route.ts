import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { checkSupplierOrder, getJosixConfig, refundSupplierOrder, validJosixSignature } from '@/lib/josix';

export const dynamic = 'force-dynamic';

// JosixLog calls this when an order changes (order.completed / order.failed). Signed with your webhook secret.
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const cfg = await getJosixConfig();
  if (!validJosixSignature(raw, req.headers.get('x-signature') ?? '', cfg.webhookSecret)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  let event: { event?: string; data?: { id?: string } } = {};
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const so = event.data?.id ? await prisma.supplierOrder.findFirst({ where: { supplierOrderId: String(event.data.id) }, select: { id: true } }) : null;
  if (so) {
    if (event.event === 'order.failed') await refundSupplierOrder(so.id, 'JosixLog could not fulfil the order');
    else if (event.event === 'order.completed') await checkSupplierOrder(so.id).catch(() => '');
  }
  return NextResponse.json({ ok: true });
}
