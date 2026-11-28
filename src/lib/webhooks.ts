import crypto from 'node:crypto';
import { prisma } from './db';

/**
 * Sends a signed event to a reseller's webhook URL (set in Dashboard → API).
 * Body: { id, event, created_at, data }. Header X-DeeDees-Signature = HMAC-SHA256(body, secret) in hex.
 * Never throws: a reseller's server being down must not break a purchase.
 */
export async function sendWebhook(userId: string, event: string, data: Record<string, unknown>): Promise<{ ok: true; status: number } | { ok: false; error: string }> {
  try {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { webhookUrl: true, webhookSecret: true } });
    if (!u?.webhookUrl || !u.webhookSecret) return { ok: false, error: 'No webhook set.' };
    const body = JSON.stringify({ id: `evt_${crypto.randomBytes(8).toString('hex')}`, event, created_at: new Date().toISOString(), data });
    const signature = crypto.createHmac('sha256', u.webhookSecret).update(body).digest('hex');
    const res = await fetch(u.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-DeeDees-Event': event, 'X-DeeDees-Signature': signature, 'User-Agent': 'DeeDees-Webhooks/1' },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? { ok: true, status: res.status } : { ok: false, error: `Your server replied ${res.status}.` };
  } catch {
    return { ok: false, error: 'Your server didn’t answer within 5 seconds.' };
  }
}
