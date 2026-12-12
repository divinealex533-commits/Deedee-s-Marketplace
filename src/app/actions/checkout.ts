'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin, requireUser } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';
import { imageType } from '@/lib/image';
import { approveCheckout, attachReceipt, cancelCheckout, payCheckoutWithWallet, rejectCheckout, startCheckout } from '@/lib/checkout';
import type { FormState } from './types';
import { prisma } from '@/lib/db';
import { buyFromSupplier } from '@/lib/josix';
import { checkoutPath, notifyUser } from '@/lib/push';

/** "Checkout" button: reserve the items and open the checkout page. */
/** Where a checkout's pages live: inside the seller's shop website, or the main dashboard. */
async function checkoutHome(id: string) {
  const c = await prisma.checkout.findUnique({ where: { id }, select: { shopSlug: true } });
  return c?.shopSlug ? { page: `/shop/${c.shopSlug}/checkout/${id}`, orders: `/shop/${c.shopSlug}/orders` } : { page: `/dashboard/checkout/${id}`, orders: '/dashboard/orders' };
}

export async function beginCheckout(fd: FormData) {
  const user = await requireUser();
  const listingId = String(fd.get('listingId') ?? '');
  // Bought from a seller's shop website: stay inside the shop (only if the product really is that seller's)
  const wantShop = String(fd.get('shop') ?? '').toLowerCase();
  const shopSlug = wantShop
    ? (await prisma.listing.findFirst({ where: { id: listingId, seller: { shopSlug: wantShop } }, select: { id: true } }))
      ? wantShop
      : null
    : null;
  const back = shopSlug ? `/shop/${shopSlug}/p/${listingId}` : `/dashboard/marketplace/${listingId}`;
  if (user.role === 'ADMIN') redirect(`${back}?error=admin`);
  if (!rateLimit(`checkout:${user.id}`, 15, 60 * 1000)) redirect(`${back}?error=slow`);

  // Supplier products (JosixLog) are paid from the wallet and bought from the supplier straight away
  const sup = await prisma.listing.findUnique({ where: { id: listingId }, select: { supplier: true } });
  if (sup?.supplier) {
    const r = await buyFromSupplier(user.id, listingId, Number(fd.get('qty')) || 1);
    revalidatePath('/dashboard', 'layout');
    if (!r.ok) redirect(`${back}?error=${r.error === 'invalid' ? 'stock' : r.error}`);
    redirect(r.delivered ? `/dashboard?bought=1` : `/dashboard/orders?processing=1`);
  }

  const result = await startCheckout({
    userId: user.id,
    listingId,
    quantity: Number(fd.get('qty')) || 1,
    ids: fd.getAll('ids').map(String),
  });
  if (!result.ok) redirect(`${back}?error=${result.error === 'invalid' ? 'stock' : result.error}`);
  if (shopSlug) await prisma.checkout.update({ where: { id: result.id }, data: { shopSlug } });
  revalidatePath('/dashboard', 'layout');
  redirect(shopSlug ? `/shop/${shopSlug}/checkout/${result.id}` : `/dashboard/checkout/${result.id}`);
}

export async function submitCheckoutProof(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = String(fd.get('checkoutId') ?? '');
  const bankAccountId = String(fd.get('bankAccountId') ?? '') || null;
  const senderName = String(fd.get('senderName') ?? '').trim().slice(0, 100);
  const file = fd.get('proof');

  if (!senderName) return { error: 'Enter the name on the account you paid from.' };
  if (!(file instanceof File) || file.size === 0) return { error: 'Attach a screenshot of your transfer receipt.' };
  if (file.size > 4 * 1024 * 1024) return { error: 'That image is too large. Use a screenshot under 4 MB.' };
  const buf = Buffer.from(await file.arrayBuffer());
  const type = imageType(buf);
  if (!type) return { error: 'The receipt must be a JPG, PNG or WebP image.' };

  if (!rateLimit(`receipt:${user.id}`, 10, 10 * 60 * 1000)) return { error: 'Too many uploads. Wait a few minutes and try again.' };
  const r = await attachReceipt(user.id, id, { bankAccountId, senderName, proof: new Uint8Array(buf), proofType: type });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/dashboard/checkout/${id}`);
  revalidatePath('/dashboard/orders');
  return { ok: 'Receipt received! We’re confirming your payment. Your logins will appear here and in My orders once approved.' };
}

export async function payWithWallet(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.role === 'ADMIN') return { error: 'Admin accounts can’t buy products.' };
  const id = String(fd.get('checkoutId') ?? '');
  const r = await payCheckoutWithWallet(user.id, id);
  if (!r.ok) return { error: r.error };
  revalidatePath('/dashboard', 'layout');
  redirect((await checkoutHome(id)).page);
}

export async function cancelMyCheckout(fd: FormData) {
  const user = await requireUser();
  const id = String(fd.get('checkoutId') ?? '');
  await cancelCheckout(user.id, id);
  revalidatePath('/dashboard', 'layout');
  redirect((await checkoutHome(id)).orders);
}

// ── Admin ────────────────────────────────────────────

export async function adminApproveCheckout(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  try {
    const id = String(fd.get('checkoutId') ?? '');
    const r = await approveCheckout(id);
    revalidatePath('/admin', 'layout');
    if (r.ok) {
      const c = await prisma.checkout.findUnique({ where: { id }, select: { id: true, userId: true, shopSlug: true, listing: { select: { title: true } } } });
      if (c) await notifyUser(c.userId, { title: '✅ Payment confirmed', body: `Your ${c.listing.title.slice(0, 60)} is ready. Tap to see your login.`, url: checkoutPath(c), tag: `co-${c.id}` });
    }
    return r.ok ? { ok: `Approved. ${r.delivered} login${r.delivered === 1 ? '' : 's'} delivered to the customer.` } : { error: r.error };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not approve.' };
  }
}

export async function adminRejectCheckout(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const reason = String(fd.get('reason') ?? '').trim().slice(0, 300) || 'We couldn’t find this payment.';
  const id = String(fd.get('checkoutId') ?? '');
  const ok = await rejectCheckout(id, reason);
  revalidatePath('/admin', 'layout');
  if (ok) {
    const c = await prisma.checkout.findUnique({ where: { id }, select: { id: true, userId: true, shopSlug: true } });
    if (c) await notifyUser(c.userId, { title: '❌ Payment not confirmed', body: reason, url: checkoutPath(c), tag: `co-${c.id}` });
  }
  return ok ? { ok: 'Rejected. The items are back in stock and the customer sees your reason.' } : { error: 'This payment was already handled.' };
}

/** Seller products: pay on Paystack. The seller's share goes straight to their bank. */
export async function payWithPaystack(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.role === 'ADMIN') return { error: 'Admin accounts can’t buy products.' };
  const id = String(fd.get('checkoutId') ?? '');
  const c = await prisma.checkout.findFirst({ where: { id, userId: user.id } });
  if (!c || c.status !== 'AWAITING_PAYMENT' || c.expiresAt < new Date()) return { error: 'This checkout has ended. Please start again.' };
  if (!rateLimit(`paystack:${user.id}`, 10, 10 * 60 * 1000)) return { error: 'Too many tries. Wait a few minutes and try again.' };
  const { splitInfo } = await import('@/lib/checkout');
  const split = await splitInfo(c.listingId);
  if (!split) return { error: 'Card payment isn’t available for this product. Please pay by transfer.' };
  const { getSellerConfig } = await import('@/lib/seller');
  const { initTransaction } = await import('@/lib/paystack');
  const { SITE_URL } = await import('@/lib/site');
  const { commission } = await getSellerConfig();
  const reference = `${c.reference}-${Date.now().toString(36).toUpperCase()}`;
  const r = await initTransaction({
    email: user.email,
    amount: c.amount,
    reference,
    subaccount: split.subaccount,
    transactionCharge: Math.round((c.amount * Math.min(Math.max(commission, 0), 100)) / 100),
    callbackUrl: `${SITE_URL}/api/paystack/callback`,
    metadata: { checkout: c.reference, custom_fields: [{ display_name: 'Order', variable_name: 'order', value: c.reference }] },
  });
  if (!r.ok) return { error: `Paystack: ${r.error}` };
  await prisma.checkout.update({ where: { id: c.id }, data: { paystackRef: reference } });
  redirect(r.data.authorization_url);
}

type RecoverResult = Awaited<ReturnType<typeof import('@/lib/checkout').recoverPaystackPayments>>;
function recoverMessage(r: RecoverResult): FormState {
  if (!r.ok) return { error: r.error };
  const delivered = r.results.filter((x) => x.status === 'delivered').length;
  const lines = r.results.map((x) => `${x.reference}: ${x.message}`).join('  •  ');
  return delivered ? { ok: `${delivered} payment${delivered === 1 ? '' : 's'} recovered and delivered. ${lines}` } : r.results.some((x) => x.status === 'already') && !r.results.some((x) => x.status !== 'already') ? { ok: lines } : { error: lines };
}

/** Customer: "I paid on Paystack but didn't get my order." */
export async function recoverMyPayment(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!rateLimit(`recover:${user.id}`, 8, 10 * 60 * 1000)) return { error: 'Too many tries. Wait a few minutes and try again.' };
  const { recoverPaystackPayments } = await import('@/lib/checkout');
  const input = String(fd.get('reference') ?? '').trim();
  const r = await recoverPaystackPayments({ input: input || user.email, userId: user.id, email: user.email });
  revalidatePath('/dashboard', 'layout');
  return recoverMessage(r);
}

/** Admin: recover any customer's Paystack payment by reference, order code or email. */
export async function adminRecoverPayment(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const { recoverPaystackPayments } = await import('@/lib/checkout');
  const input = String(fd.get('reference') ?? '').trim();
  if (!input) return { error: 'Enter a reference, order code or email.' };
  const r = await recoverPaystackPayments({ input });
  revalidatePath('/admin', 'layout');
  return recoverMessage(r);
}
