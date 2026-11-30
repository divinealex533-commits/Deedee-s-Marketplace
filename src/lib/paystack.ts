import crypto from 'node:crypto';
import { unstable_cache } from 'next/cache';

/**
 * Paystack (https://paystack.com/docs/api). Used for split payments on SELLER products:
 * the customer pays at Paystack, the seller's share settles to their bank (a Paystack "subaccount")
 * and the site's commission settles to the owner's Paystack account.
 * Needs PAYSTACK_SECRET_KEY in Vercel. Without it, everything falls back to the manual flow.
 */
const BASE = 'https://api.paystack.co';
const key = () => process.env.PAYSTACK_SECRET_KEY?.trim() || '';

export function paystackEnabled() {
  return /^sk_(live|test)_/.test(key());
}
export function paystackIsTest() {
  return key().startsWith('sk_test_');
}

type Res<T> = { ok: true; data: T } | { ok: false; error: string };

async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<Res<T>> {
  if (!paystackEnabled()) return { ok: false, error: 'Paystack isn’t connected yet.' };
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: init?.method ?? 'GET',
      headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(20000),
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
    if (!res.ok || !json?.status) return { ok: false, error: json?.message || `Paystack error ${res.status}` };
    return { ok: true, data: json.data as T };
  } catch {
    return { ok: false, error: 'Couldn’t reach Paystack. Please try again.' };
  }
}

export type Bank = { name: string; code: string };

/** Nigerian banks and wallets (Opay, Palmpay, Kuda…). Cached for a day. */
export const listBanks = unstable_cache(
  async (): Promise<Bank[]> => {
    const out: Bank[] = [];
    for (let page = 1; page <= 5; page++) {
      const r = await api<{ name: string; code: string; active: boolean; is_deleted?: boolean }[]>(`/bank?country=nigeria&perPage=100&page=${page}`);
      if (!r.ok) break;
      for (const b of r.data) if (b.active !== false && !b.is_deleted && b.code) out.push({ name: b.name, code: b.code });
      if (r.data.length < 100) break;
    }
    const seen = new Set<string>();
    return out.filter((b) => (seen.has(b.code) ? false : (seen.add(b.code), true))).sort((a, b) => a.name.localeCompare(b.name));
  },
  ['paystack-banks'],
  { revalidate: 86400 },
);

export async function resolveAccount(accountNumber: string, bankCode: string) {
  return api<{ account_name: string; account_number: string }>(`/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`);
}

/** Creates (or updates) the seller's split account. percentage = the site's commission. */
export async function upsertSubaccount(opts: { existing?: string | null; businessName: string; bankCode: string; accountNumber: string; percentage: number; email?: string }) {
  const body = {
    business_name: opts.businessName.slice(0, 100),
    settlement_bank: opts.bankCode,
    account_number: opts.accountNumber,
    percentage_charge: opts.percentage,
    primary_contact_email: opts.email,
  };
  if (opts.existing) {
    const r = await api<{ subaccount_code: string }>(`/subaccount/${encodeURIComponent(opts.existing)}`, { method: 'PUT', body });
    if (r.ok) return { ok: true as const, code: r.data.subaccount_code || opts.existing };
  }
  const r = await api<{ subaccount_code: string }>('/subaccount', { method: 'POST', body });
  return r.ok ? { ok: true as const, code: r.data.subaccount_code } : { ok: false as const, error: r.error };
}

/**
 * Starts a payment. transactionCharge (kobo) is exactly what the site keeps;
 * the rest settles to the seller's subaccount, which also pays Paystack's fee (bearer: subaccount).
 */
export async function initTransaction(opts: { email: string; amount: number; reference: string; subaccount?: string; transactionCharge?: number; callbackUrl: string; metadata?: Record<string, unknown> }) {
  return api<{ authorization_url: string; reference: string }>('/transaction/initialize', {
    method: 'POST',
    body: {
      email: opts.email,
      amount: String(opts.amount),
      currency: 'NGN',
      reference: opts.reference,
      callback_url: opts.callbackUrl,
      ...(opts.subaccount ? { subaccount: opts.subaccount, transaction_charge: opts.transactionCharge, bearer: 'subaccount' } : {}),
      metadata: opts.metadata,
    },
  });
}

/**
 * What the customer pays so their wallet gets exactly `credit` after Paystack's local fee
 * (1.5% + ₦100, ₦100 waived under ₦2,500, capped at ₦2,000). All in kobo.
 */
export function topupCharge(credit: number) {
  const withHundred = credit >= 250000 ? credit + 10000 : credit;
  let charge = Math.ceil(withHundred / (1 - 0.015));
  if (charge - credit > 200000) charge = credit + 200000;
  return { charge, fee: charge - credit };
}

export async function verifyTransaction(reference: string) {
  return api<{ status: string; amount: number; currency: string; reference: string }>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

/** Paystack signs webhooks with HMAC-SHA512 of the raw body using the secret key. */
export function validWebhook(rawBody: string, signature: string | null) {
  if (!signature || !paystackEnabled()) return false;
  const expected = crypto.createHmac('sha512', key()).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Successful Paystack payments made with an email address (last ~60 days). */
export async function successfulPaymentsByEmail(email: string) {
  const cust = await api<{ id: number }>(`/customer/${encodeURIComponent(email)}`);
  if (!cust.ok) return { ok: false as const, error: cust.error };
  const from = new Date(Date.now() - 60 * 86400000).toISOString();
  const r = await api<{ reference: string; amount: number; status: string; paid_at: string }[]>(`/transaction?customer=${cust.data.id}&status=success&perPage=100&from=${encodeURIComponent(from)}`);
  return r.ok ? { ok: true as const, data: r.data } : { ok: false as const, error: r.error };
}
