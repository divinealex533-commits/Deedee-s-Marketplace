import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { authenticate, fail, ok, purchasePayload } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/purchases/{id} — status of a supplier purchase (processing / delivered / refunded) with its logins. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(req);
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const so = await prisma.supplierOrder.findFirst({ where: { id, userId: auth.user.id }, select: { id: true } });
  if (!so) return fail(404, 'purchase_not_found', 'No purchase with that id on your account.');
  return ok(await purchasePayload(so.id));
}
