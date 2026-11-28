'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { newApiKey } from '@/lib/api';
import type { FormState } from './types';

const MAX_KEYS = 5;

/** Creates an API key. The full key is returned once (in `ok`) and never stored. */
export async function createApiKey(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = String(fd.get('name') ?? '').trim().slice(0, 40) || 'My API key';
  const purpose = String(fd.get('purpose') ?? '').trim().slice(0, 300);
  if (purpose.length < 5) return { error: 'Tell us briefly where you’ll use the key (e.g. your website link).' };
  const pending = await prisma.apiKey.count({ where: { userId: user.id, approved: false, rejectedAt: null, revokedAt: null } });
  if (pending >= 2) return { error: 'You already have keys waiting for approval. We’ll review them shortly.' };

  const active = await prisma.apiKey.count({ where: { userId: user.id, revokedAt: null, rejectedAt: null } });
  if (active >= MAX_KEYS) return { error: `You can have up to ${MAX_KEYS} active keys. Revoke one first.` };

  const { key, hash, prefix } = newApiKey();
  // New keys must be approved by the admin before they work
  await prisma.apiKey.create({ data: { userId: user.id, name, purpose, prefix, keyHash: hash, approved: false } });
  revalidatePath('/dashboard/api');
  return { ok: key };
}

export async function revokeApiKey(fd: FormData) {
  const user = await requireUser();
  await prisma.apiKey.updateMany({
    where: { id: String(fd.get('id')), userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  revalidatePath('/dashboard/api');
}

// ── Webhooks (reseller sites get notified when orders/deposits change) ──

function okWebhookUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(\d+\.){3}\d+$/.test(h) || h.includes(':')) return false;
    return true;
  } catch {
    return false;
  }
}

export async function saveWebhook(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const url = String(fd.get('url') ?? '').trim();
  if (!url) {
    await prisma.user.update({ where: { id: user.id }, data: { webhookUrl: null } });
    revalidatePath('/dashboard/api');
    return { ok: 'Webhook turned off.' };
  }
  if (url.length > 300 || !okWebhookUrl(url)) return { error: 'Use a public https:// address on your own website, e.g. https://mysite.com/deedees-webhook' };
  const secret = user.webhookSecret || `whsec_${(await import('node:crypto')).randomBytes(24).toString('hex')}`;
  await prisma.user.update({ where: { id: user.id }, data: { webhookUrl: url, webhookSecret: secret } });
  revalidatePath('/dashboard/api');
  return { ok: 'Webhook saved. We’ll send events to it from now on.' };
}

export async function rotateWebhookSecret(_: FormState): Promise<FormState> {
  const user = await requireUser();
  const secret = `whsec_${(await import('node:crypto')).randomBytes(24).toString('hex')}`;
  await prisma.user.update({ where: { id: user.id }, data: { webhookSecret: secret } });
  revalidatePath('/dashboard/api');
  return { ok: 'New signing secret created. Update it on your website.' };
}

export async function testWebhook(_: FormState): Promise<FormState> {
  const user = await requireUser();
  if (!user.webhookUrl) return { error: 'Save a webhook URL first.' };
  const { sendWebhook } = await import('@/lib/webhooks');
  const r = await sendWebhook(user.id, 'ping', { message: 'Hello from DeeDee’s Marketplace' });
  return r.ok ? { ok: `Your server replied ${r.status}. Webhooks are working.` } : { error: `Couldn’t deliver: ${r.error}` };
}
