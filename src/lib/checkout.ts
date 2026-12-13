import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { recordSellerEarnings } from './seller';

type Tx = Prisma.TransactionClient;

export const PAY_WINDOW_MINUTES = 60;
export const MAX_PER_CHECKOUT = 50;
const MAX_OPEN_CHECKOUTS = 3;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid typos
export function makeReference() {
  let s = 'DD';
  for (let i = 0; i < 6; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return s;
}

type StartResult = { ok: true; id: string } | { ok: false; error: 'stock' | 'gone' | 'invalid' | 'too_many' };

/** Creates a checkout and reserves the logins so nobody else can buy them while the customer pays. */
export async function startCheckout(opts: { userId: string; listingId: string; quantity: number; ids?: string[] }): Promise<StartResult> {
  await expireCheckouts();
  const ids = [...new Set((opts.ids ?? []).filter(Boolean))].slice(0, MAX_PER_CHECKOUT);
  const qty = ids.length || Math.floor(opts.quantity);
  if (!Number.isFinite(qty) || qty < 1 || qty > MAX_PER_CHECKOUT) return { ok: false, error: 'invalid' };

  const open = await prisma.checkout.count({ where: { userId: opts.userId, status: 'AWAITING_PAYMENT' } });
  if (open >= MAX_OPEN_CHECKOUTS) return { ok: false, error: 'too_many' };

  try {
    const id = await prisma.$transaction(async (tx) => {
      const listing = await tx.listing.findUnique({ where: { id: opts.listingId } });
      if (!listing || !listing.active) throw new Error('GONE');

      const picked = ids.length
        ? await tx.credential.findMany({ where: { id: { in: ids }, listingId: listing.id, status: 'AVAILABLE' }, select: { id: true } })
        : await tx.credential.findMany({ where: { listingId: listing.id, status: 'AVAILABLE' }, orderBy: { createdAt: 'asc' }, take: qty, select: { id: true } });
      if (picked.length !== qty) throw new Error('STOCK');

      const checkout = await tx.checkout.create({
        data: {
          reference: makeReference(),
          userId: opts.userId,
          listingId: listing.id,
          quantity: qty,
          unitPrice: listing.price,
          amount: listing.price * qty,
          expiresAt: new Date(Date.now() + PAY_WINDOW_MINUTES * 60 * 1000),
        },
      });
      const claim = await tx.credential.updateMany({
        where: { id: { in: picked.map((c) => c.id) }, status: 'AVAILABLE' },
        data: { status: 'RESERVED', checkoutId: checkout.id },
      });
      if (claim.count !== qty) throw new Error('STOCK');
      return checkout.id;
    });
    return { ok: true, id };
  } catch (e) {
    if (e instanceof Error && e.message === 'STOCK') return { ok: false, error: 'stock' };
    if (e instanceof Error && e.message === 'GONE') return { ok: false, error: 'gone' };
    throw e;
  }
}

/** Puts reserved logins back on sale. */
async function release(tx: Tx, checkoutId: string) {
  await tx.credential.updateMany({ where: { checkoutId, status: 'RESERVED' }, data: { status: 'AVAILABLE', checkoutId: null } });
}

/** Checkouts left unpaid past their time limit are closed and their logins released. */
export async function expireCheckouts() {
  const stale = await prisma.checkout.findMany({
    where: { status: 'AWAITING_PAYMENT', expiresAt: { lt: new Date() } },
    select: { id: true, paystackRef: true },
    take: 100,
  });
  for (const c of stale) {
    // Started a Paystack payment? Ask Paystack first: if they paid, deliver instead of expiring
    if (c.paystackRef) {
      const r = await confirmPaystackPayment(c.paystackRef).catch(() => null);
      if (r?.ok) continue;
    }
    await prisma.$transaction(async (tx) => {
      const r = await tx.checkout.updateMany({ where: { id: c.id, status: 'AWAITING_PAYMENT' }, data: { status: 'EXPIRED' } });
      if (r.count) await release(tx, c.id);
    });
  }
  return stale.length;
}

export async function cancelCheckout(userId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.checkout.updateMany({ where: { id, userId, status: 'AWAITING_PAYMENT' }, data: { status: 'CANCELLED' } });
    if (r.count) await release(tx, id);
    return r.count === 1;
  });
}

/**
 * Holds logins for a checkout that lost its reservation (it expired before the receipt came in).
 * Best effort: takes whatever is in stock, up to the quantity bought.
 */
async function topUpReservation(tx: Tx, checkoutId: string, listingId: string, quantity: number) {
  const held = await tx.credential.count({ where: { checkoutId, status: 'RESERVED' } });
  const missing = quantity - held;
  if (missing <= 0) return 0;
  const free = await tx.credential.findMany({ where: { listingId, status: 'AVAILABLE' }, orderBy: { createdAt: 'asc' }, take: missing, select: { id: true } });
  if (!free.length) return 0;
  const r = await tx.credential.updateMany({ where: { id: { in: free.map((c) => c.id) }, status: 'AVAILABLE' }, data: { status: 'RESERVED', checkoutId } });
  return r.count;
}

/** Delivers the reserved logins: creates the orders and marks the logins sold. */
async function fulfil(tx: Tx, c: { id: string; userId: string; listingId: string; unitPrice: number; quantity: number }) {
  await topUpReservation(tx, c.id, c.listingId, c.quantity);
  const creds = await tx.credential.findMany({ where: { checkoutId: c.id, status: 'RESERVED' }, select: { id: true }, take: c.quantity });
  if (creds.length < c.quantity) {
    const short = c.quantity - creds.length;
    throw new Error(`Not enough stock to deliver this order: add ${short} more login${short === 1 ? '' : 's'} to this product, then approve again.`);
  }
  await tx.credential.updateMany({ where: { id: { in: creds.map((x) => x.id) } }, data: { status: 'SOLD' } });
  await tx.order.createMany({
    data: creds.map((x) => ({ userId: c.userId, listingId: c.listingId, credentialId: x.id, amount: c.unitPrice, checkoutId: c.id })),
  });
  await recordSellerEarnings(tx, { checkoutId: c.id });
  return creds.length;
}

/** A customer who paid after the timer ran out can still send their receipt for this long. */
export const LATE_RECEIPT_HOURS = 48;

/** Expired checkouts, and rejected ones (e.g. "screenshot unclear"), can take a new receipt for a while. */
export function canResendReceipt(c: { status: string; expiresAt: Date; reviewedAt: Date | null }) {
  const limit = LATE_RECEIPT_HOURS * 3600 * 1000;
  if (c.status === 'EXPIRED') return Date.now() - c.expiresAt.getTime() < limit;
  if (c.status === 'REJECTED') return Date.now() - (c.reviewedAt ?? c.expiresAt).getTime() < limit;
  return false;
}

/** Moves a checkout to "under review" with the customer's receipt, re-holding stock if it had expired. */
export async function attachReceipt(userId: string, id: string, data: { bankAccountId: string | null; senderName: string; proof: Uint8Array<ArrayBuffer>; proofType: string }) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.checkout.findFirst({ where: { id, userId } });
    if (!c) return { ok: false as const, error: 'Checkout not found.' };
    const lateOk = canResendReceipt(c);
    const onTime = c.status === 'AWAITING_PAYMENT';
    if (!onTime && !lateOk) return { ok: false as const, error: 'This checkout is no longer waiting for payment. If you already paid, message us on Telegram (@deedeesmarketsupport) with your reference.' };
    const r = await tx.checkout.updateMany({
      where: { id, status: c.status },
      data: { status: 'UNDER_REVIEW', bankAccountId: data.bankAccountId, senderName: data.senderName, proof: data.proof, proofType: data.proofType, paidAt: new Date() },
    });
    if (r.count !== 1) return { ok: false as const, error: 'This checkout just changed. Refresh the page and try again.' };
    if (lateOk) await topUpReservation(tx, c.id, c.listingId, c.quantity);
    return { ok: true as const };
  });
}

/** Admin confirms the money arrived. Works for checkouts with or without an uploaded receipt. */
export async function approveCheckout(id: string) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.checkout.findUnique({ where: { id } });
    if (!c) return { ok: false as const, error: 'Not found.' };
    const claim = await tx.checkout.updateMany({
      where: { id, status: { in: ['UNDER_REVIEW', 'AWAITING_PAYMENT', 'EXPIRED'] } },
      data: { status: 'COMPLETED', reviewedAt: new Date(), paidAt: c.paidAt ?? new Date() },
    });
    if (claim.count !== 1) return { ok: false as const, error: 'This payment was already handled.' };
    const delivered = await fulfil(tx, c);
    // Paid on Paystack (split): the seller already got their share, never add it to their balance too
    if (c.paystackRef && c.senderName === 'Paystack') {
      await tx.sellerEarning.updateMany({ where: { order: { checkoutId: c.id } }, data: { status: 'APPROVED', direct: true, reviewedAt: new Date() } });
    }
    return { ok: true as const, delivered };
  });
}

export async function rejectCheckout(id: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.checkout.updateMany({
      where: { id, status: { in: ['UNDER_REVIEW', 'AWAITING_PAYMENT', 'EXPIRED'] } },
      data: { status: 'REJECTED', rejectReason: reason, reviewedAt: new Date() },
    });
    if (r.count) await release(tx, id);
    return r.count === 1;
  });
}

/** Pay a checkout from the wallet balance instead of a transfer: instant delivery. */
export async function payCheckoutWithWallet(userId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.checkout.findFirst({ where: { id, userId, status: 'AWAITING_PAYMENT' } });
    if (!c || c.expiresAt < new Date()) return { ok: false as const, error: 'This checkout has ended. Please start again.' };
    const debit = await tx.user.updateMany({ where: { id: userId, balance: { gte: c.amount } }, data: { balance: { decrement: c.amount } } });
    if (debit.count !== 1) return { ok: false as const, error: 'Your wallet balance is too low for this order.' };
    const claim = await tx.checkout.updateMany({ where: { id, status: 'AWAITING_PAYMENT' }, data: { status: 'COMPLETED', paidAt: new Date(), reviewedAt: new Date() } });
    if (claim.count !== 1) throw new Error('This checkout was already paid.');
    const listing = await tx.listing.findUniqueOrThrow({ where: { id: c.listingId }, select: { title: true } });
    await tx.transaction.create({
      data: { userId, type: 'PURCHASE', amount: -c.amount, description: `Bought ${c.quantity} × ${listing.title}` },
    });
    await fulfil(tx, c);
    return { ok: true as const };
  });
}

// ── Paystack split payments (seller products) ───────────

/** Is this checkout paid by Paystack split (a seller product whose seller has automatic payouts)? */
export async function splitInfo(listingId: string) {
  const { paystackEnabled } = await import('./paystack');
  if (!paystackEnabled()) return null;
  const l = await prisma.listing.findUnique({ where: { id: listingId }, select: { seller: { select: { paystackSubaccount: true, sellerUntil: true } } } });
  const code = l?.seller?.paystackSubaccount;
  return code ? { subaccount: code } : null;
}

/**
 * Confirms a Paystack payment and delivers the logins. Safe to call many times (callback + webhook).
 * The seller's share already went to their bank, so their earnings are marked as paid directly.
 */
export async function confirmPaystackPayment(reference: string): Promise<{ ok: true; checkoutId: string } | { ok: false; checkoutId?: string; error: string }> {
  const { verifyTransaction } = await import('./paystack');
  const c = await prisma.checkout.findFirst({ where: { paystackRef: reference } });
  if (!c) return { ok: false, error: 'Payment not found.' };
  if (c.status === 'COMPLETED') return { ok: true, checkoutId: c.id };
  const v = await verifyTransaction(reference);
  if (!v.ok) return { ok: false, checkoutId: c.id, error: v.error };
  if (v.data.status !== 'success') return { ok: false, checkoutId: c.id, error: 'The payment wasn’t completed.' };
  if (v.data.currency !== 'NGN' || v.data.amount < c.amount) return { ok: false, checkoutId: c.id, error: 'The amount paid doesn’t match this order. Please contact support.' };

  try {
    await prisma.$transaction(async (tx) => {
      const claim = await tx.checkout.updateMany({
        where: { id: c.id, status: { in: ['AWAITING_PAYMENT', 'EXPIRED', 'CANCELLED', 'UNDER_REVIEW'] } },
        data: { status: 'COMPLETED', paidAt: new Date(), reviewedAt: new Date(), senderName: 'Paystack' },
      });
      if (claim.count !== 1) return; // already handled by the other request
      await fulfil(tx, c);
      await tx.sellerEarning.updateMany({ where: { order: { checkoutId: c.id } }, data: { status: 'APPROVED', direct: true, reviewedAt: new Date() } });
    });
    return { ok: true, checkoutId: c.id };
  } catch (e) {
    // Paid but stock ran out (e.g. paid after the timer): keep it for the admin to sort out, never lose the payment
    await prisma.checkout.updateMany({
      where: { id: c.id, status: { not: 'COMPLETED' } },
      data: { status: 'UNDER_REVIEW', paidAt: new Date(), senderName: 'Paystack', rejectReason: `Paid on Paystack (${reference}) but couldn’t deliver: ${e instanceof Error ? e.message : 'error'}` },
    });
    return { ok: false, checkoutId: c.id, error: 'Payment received. We’re preparing your order and will deliver it shortly.' };
  }
}

/**
 * Backup for the Paystack webhook (the account's single webhook URL is used by another site):
 * re-checks recent Paystack payments that never came back to the site. Runs daily and from the orders page.
 */
export async function sweepPaystackPayments(userId?: string) {
  const { paystackEnabled } = await import('./paystack');
  if (!paystackEnabled()) return 0;
  const open = await prisma.checkout.findMany({
    where: {
      ...(userId ? { userId } : {}),
      paystackRef: { not: null },
      status: { in: ['AWAITING_PAYMENT', 'EXPIRED', 'CANCELLED'] },
      createdAt: { gte: new Date(Date.now() - 3 * 86400000) },
    },
    select: { paystackRef: true },
    take: 50,
  });
  let done = 0;
  for (const c of open) {
    const r = await confirmPaystackPayment(c.paystackRef!).catch(() => null);
    if (r?.ok) done++;
  }
  return done;
}

/**
 * Payment recovery: a customer (or the admin) gives a Paystack reference, an order code (DDXXXXXX)
 * or an email, and every matching paid-but-undelivered order is delivered.
 * Customers can only recover their own orders.
 */
export async function recoverPaystackPayments(opts: { input: string; userId?: string; email?: string }) {
  const { paystackEnabled, successfulPaymentsByEmail, verifyTransaction } = await import('./paystack');
  if (!paystackEnabled()) return { ok: false as const, error: 'Card payments aren’t switched on yet.' };
  const input = opts.input.trim();
  const owner = opts.userId ? { userId: opts.userId } : {};
  const results: { reference: string; status: 'delivered' | 'already' | 'notpaid' | 'held'; message: string }[] = [];

  // Which Paystack references to check
  let refs: string[] = [];
  const email = input.includes('@') ? input.toLowerCase() : opts.email?.toLowerCase();
  if (input.includes('@') || (!input && email)) {
    if (!email) return { ok: false as const, error: 'Enter an email or a reference.' };
    if (opts.userId && opts.email && email !== opts.email.toLowerCase()) return { ok: false as const, error: 'You can only check payments made with your own account’s email.' };
    const r = await successfulPaymentsByEmail(email);
    if (!r.ok) return { ok: false as const, error: r.error.includes('not found') ? 'No Paystack payments found for that email.' : r.error };
    refs = r.data.map((t) => t.reference).filter((x) => /^DD[A-Z0-9]{6}-/i.test(x) || /^WL[A-Z0-9]{8,}$/i.test(x));
    if (!refs.length) return { ok: false as const, error: 'No DeeDee’s payments found on Paystack for that email in the last 60 days.' };
  } else {
    const code = input.toUpperCase().replace(/\s+/g, '');
    if (!/^DD[A-Z0-9]{6}(-[A-Z0-9]+)?$/.test(code) && !/^WL[A-Z0-9]{8,}$/.test(code)) return { ok: false as const, error: 'That doesn’t look like a DeeDee’s reference. It starts with DD (orders) or WL (wallet top-ups).' };
    if (code.includes('-') || code.startsWith('WL')) refs = [code];
    else {
      const c = await prisma.checkout.findFirst({ where: { reference: code, ...owner }, select: { paystackRef: true } });
      if (!c) return { ok: false as const, error: 'We couldn’t find that order on your account.' };
      if (!c.paystackRef) return { ok: false as const, error: 'That order wasn’t paid on Paystack. If you paid by bank transfer, upload your receipt on the order page.' };
      refs = [c.paystackRef];
    }
  }

  for (const ref of [...new Set(refs.map((r) => r.toUpperCase()))].slice(0, 20)) {
    if (ref.startsWith('WL')) {
      const { confirmTopup } = await import('./topup');
      const t = await confirmTopup(ref, opts.userId);
      if (t.ok) results.push({ reference: ref, status: t.already ? 'already' : 'delivered', message: t.already ? 'Wallet top-up already credited.' : `Wallet top-up recovered: ${(t.amount / 100).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })} added to your wallet.` });
      else if (!opts.userId || t.error !== 'Top-up not found.') results.push({ reference: ref, status: 'notpaid', message: t.error });
      continue;
    }
    const c = await prisma.checkout.findFirst({ where: { reference: ref.split('-')[0], ...owner }, select: { id: true, status: true, paystackRef: true } });
    if (!c) {
      if (!opts.userId) results.push({ reference: ref, status: 'notpaid', message: 'No matching order on the site.' });
      continue;
    }
    if (c.status === 'COMPLETED') {
      results.push({ reference: ref, status: 'already', message: 'Already delivered. See My orders.' });
      continue;
    }
    const v = await verifyTransaction(ref);
    if (!v.ok || v.data.status !== 'success') {
      results.push({ reference: ref, status: 'notpaid', message: v.ok ? 'Paystack says this payment wasn’t completed.' : v.error });
      continue;
    }
    // Point the order at the payment that actually succeeded, then deliver
    await prisma.checkout.update({ where: { id: c.id }, data: { paystackRef: ref } });
    const done = await confirmPaystackPayment(ref);
    results.push(done.ok ? { reference: ref, status: 'delivered', message: 'Found and delivered. Your login is in My orders.' } : { reference: ref, status: 'held', message: done.error });
  }
  if (!results.length) return { ok: false as const, error: 'No matching orders found on your account.' };
  return { ok: true as const, results };
}
