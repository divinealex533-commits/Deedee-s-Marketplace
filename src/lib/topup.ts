import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { getReferralConfig } from './settings';
import { initTransaction, topupCharge, verifyTransaction } from './paystack';
import { SITE_URL } from './site';
import { notifyUser } from './push';
import { naira } from './format';

type Tx = Prisma.TransactionClient;

/** Wallet top-ups paid on Paystack: credited instantly, no receipt to review. References start with WL. */
export function isTopupRef(ref: string) {
  return /^WL[A-Z0-9]{8,}$/i.test(ref);
}

/** Referrer reward on a customer's first qualifying deposit (same rule as approved bank deposits). */
export async function payReferralBonus(tx: Tx, userId: string, amount: number) {
  const ref = await getReferralConfig();
  if (!ref.enabled || ref.percent <= 0 || amount < ref.minDeposit * 100) return;
  const u = await tx.user.findUnique({ where: { id: userId }, select: { name: true, referredById: true, referralBonusPaid: true } });
  if (!u?.referredById || u.referralBonusPaid) return;
  const bonus = Math.min(Math.round((amount * ref.percent) / 100), ref.maxBonus * 100);
  const claim = await tx.user.updateMany({ where: { id: userId, referralBonusPaid: false }, data: { referralBonusPaid: true } });
  if (claim.count === 1 && bonus > 0) {
    await tx.user.update({ where: { id: u.referredById }, data: { balance: { increment: bonus } } });
    await tx.transaction.create({ data: { userId: u.referredById, type: 'REFERRAL', amount: bonus, description: `Referral bonus: ${u.name.split(' ')[0]} funded their wallet` } });
  }
}

export async function startTopup(user: { id: string; email: string }, creditKobo: number) {
  const { charge } = topupCharge(creditKobo);
  const reference = `WL${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  await prisma.transaction.create({
    data: { userId: user.id, type: 'FUNDING', status: 'PENDING', amount: creditKobo, reference, description: 'Wallet top-up (Paystack)' },
  });
  const r = await initTransaction({
    email: user.email,
    amount: charge,
    reference,
    callbackUrl: `${SITE_URL}/api/paystack/callback`,
    metadata: { purpose: 'wallet_topup', custom_fields: [{ display_name: 'Purpose', variable_name: 'purpose', value: 'DeeDee’s wallet top-up' }] },
  });
  if (!r.ok) {
    await prisma.transaction.updateMany({ where: { reference, status: 'PENDING' }, data: { status: 'FAILED' } });
    return { ok: false as const, error: r.error };
  }
  return { ok: true as const, url: r.data.authorization_url };
}

/** Checks a top-up with Paystack and credits the wallet once. Safe to call repeatedly. */
export async function confirmTopup(reference: string, userId?: string): Promise<{ ok: true; amount: number; already?: boolean } | { ok: false; error: string }> {
  const t = await prisma.transaction.findFirst({ where: { reference, type: 'FUNDING', ...(userId ? { userId } : {}) } });
  if (!t) return { ok: false, error: 'Top-up not found.' };
  if (t.status === 'SUCCESS') return { ok: true, amount: t.amount, already: true };
  const v = await verifyTransaction(reference);
  if (!v.ok) return { ok: false, error: v.error };
  if (v.data.status !== 'success') {
    // Customer left Paystack without paying: after an hour, stop showing it as pending.
    // (Still recoverable: a late successful payment is credited by the same code below.)
    if (['abandoned', 'failed', 'reversed'].includes(v.data.status) && t.status === 'PENDING' && Date.now() - t.createdAt.getTime() > 3600_000) {
      await prisma.transaction.updateMany({ where: { id: t.id, status: 'PENDING' }, data: { status: 'FAILED', description: 'Top-up not completed on Paystack' } });
    }
    return { ok: false, error: 'The payment wasn’t completed.' };
  }
  const { charge } = topupCharge(t.amount);
  if (v.data.currency !== 'NGN' || v.data.amount < charge - 100) return { ok: false, error: 'The amount paid doesn’t match. Please contact support.' };

  const credited = await prisma.$transaction(async (tx) => {
    const claim = await tx.transaction.updateMany({ where: { id: t.id, status: { in: ['PENDING', 'FAILED'] } }, data: { status: 'SUCCESS', description: 'Wallet top-up (Paystack)' } });
    if (claim.count !== 1) return false;
    await tx.user.update({ where: { id: t.userId }, data: { balance: { increment: t.amount } } });
    // A matching approved deposit keeps referral rewards and the giveaway counting it
    await tx.deposit.create({
      data: { userId: t.userId, amount: t.amount, approvedAmount: t.amount, senderName: 'Paystack', note: reference, proof: new Uint8Array(0), proofType: 'paystack', status: 'APPROVED', reviewNote: 'Paid on Paystack', reviewedAt: new Date() },
    });
    await payReferralBonus(tx, t.userId, t.amount);
    return true;
  });
  if (credited) await notifyUser(t.userId, { title: '✅ Wallet funded', body: `${naira(t.amount)} has been added to your wallet.`, url: '/dashboard/wallet', tag: `topup-${t.id}` });
  return { ok: true, amount: t.amount, already: !credited };
}

/** Recent top-ups that never came back from Paystack (the webhook goes to another site). */
export async function sweepTopups(userId?: string) {
  const open = await prisma.transaction.findMany({
    where: { ...(userId ? { userId } : {}), type: 'FUNDING', status: 'PENDING', reference: { startsWith: 'WL' }, createdAt: { gte: new Date(Date.now() - 3 * 86400000) } },
    select: { reference: true },
    take: 30,
  });
  let n = 0;
  for (const t of open) {
    const r = await confirmTopup(t.reference!).catch(() => null);
    if (r?.ok && !r.already) n++;
  }
  return n;
}
