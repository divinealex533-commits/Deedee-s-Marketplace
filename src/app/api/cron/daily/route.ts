import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { autoCompleteOrders } from '@/lib/orders';
import { expireCheckouts } from '@/lib/checkout';
import { pauseExpiredSellers } from '@/lib/seller';
import { sweepPaystackPayments } from '@/lib/checkout';
import { sweepTopups } from '@/lib/topup';
import { notifyNewSales, sendCheckoutReminders } from '@/lib/push';
import { checkPendingSupplierOrders, getJosixConfig, syncJosix } from '@/lib/josix';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Runs once a day (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const completed = await autoCompleteOrders();
  const expired = await expireCheckouts();
  const sellerListingsPaused = await pauseExpiredSellers();
  const paystackRecovered = (await sweepPaystackPayments().catch(() => 0)) + (await sweepTopups().catch(() => 0));
  await notifyNewSales(); // any sale alerts that didn't go out
  await sendCheckoutReminders(true);
  // JosixLog: refresh prices/stock and chase any orders still waiting
  const josix = await getJosixConfig();
  const supplierSync = josix.apiKey ? await syncJosix().catch(() => null) : null;
  const supplierChecked = josix.apiKey ? await checkPendingSupplierOrders().catch(() => 0) : 0;
  // Housekeeping: drop visitor rows older than 90 days
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const { count: visitsDeleted } = await prisma.visit.deleteMany({ where: { createdAt: { lt: cutoff } } });

  return NextResponse.json({ ok: true, completed, expired, sellerListingsPaused, paystackRecovered, supplierSync, supplierChecked, visitsDeleted });
}
