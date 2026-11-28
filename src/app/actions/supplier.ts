'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { naira } from '@/lib/format';
import { checkSupplierOrder, deliverSupplierOrder, getJosixConfig, josixBalance, refundSupplierOrder, saveJosixConfig, syncJosix } from '@/lib/josix';
import type { FormState } from './types';

export async function saveSupplierSettings(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const cfg = await getJosixConfig();
  const apiKey = String(fd.get('apiKey') ?? '').trim() || cfg.apiKey;
  const webhookSecret = String(fd.get('webhookSecret') ?? '').trim() || cfg.webhookSecret;
  const markup = Number(fd.get('markup'));
  if (!Number.isFinite(markup) || markup < 0 || markup > 1_000_000) return { error: 'Enter the markup in naira, e.g. 3000.' };
  const rate = Number(fd.get('rate') ?? cfg.rate);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 100_000) return { error: 'Enter the price rate, e.g. 24.' };
  if (apiKey && !/^mapi_\S+$/.test(apiKey)) return { error: 'That doesn’t look like a JosixLog key. It starts with mapi_ (copy the whole key).' };
  if (apiKey) {
    const b = await josixBalance(apiKey, rate);
    if (!b.ok) return { error: `JosixLog didn’t accept the key: ${b.error}` };
  }
  const markupChanged = markup !== cfg.markup || rate !== cfg.rate;
  await saveJosixConfig({ ...cfg, apiKey, webhookSecret, markup, rate, enabled: fd.get('enabled') === 'on' && Boolean(apiKey) });
  revalidatePath('/admin/supplier');
  return { ok: `Saved.${markupChanged ? ' Tap “Sync products” to update prices.' : ''}` };
}

export async function syncSupplier(_: FormState): Promise<FormState> {
  await requireAdmin();
  let r: Awaited<ReturnType<typeof syncJosix>>;
  try {
    r = await syncJosix();
  } catch (e) {
    console.error('JosixLog sync failed', e);
    return { error: 'Sync failed while reading JosixLog’s reply. Please send a screenshot of this to support.' };
  }
  revalidatePath('/', 'layout');
  if (!r.ok) return { error: r.error };
  return { ok: `Synced ${r.total} products: ${r.added} new, ${r.updated} updated.` };
}

export async function supplierBalance(_: FormState): Promise<FormState> {
  await requireAdmin();
  const cfg = await getJosixConfig();
  if (!cfg.apiKey) return { error: 'Add your API key first.' };
  const b = await josixBalance(cfg.apiKey);
  return b.ok ? { ok: `Your JosixLog wallet: ${naira(b.kobo)}` } : { error: b.error };
}

export async function checkSupplierOrderAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const note = await checkSupplierOrder(String(fd.get('id') ?? ''));
  revalidatePath('/admin/supplier');
  return { ok: note };
}

export async function pasteSupplierLogins(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const lines = String(fd.get('logins') ?? '').split(/\r?\n/);
  const r = await deliverSupplierOrder(String(fd.get('id') ?? ''), lines);
  revalidatePath('/admin/supplier');
  return r.ok ? { ok: `Delivered ${r.delivered} login${r.delivered === 1 ? '' : 's'}. The customer can see them in My orders.` } : { error: r.error };
}

export async function refundSupplierOrderAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const done = await refundSupplierOrder(String(fd.get('id') ?? ''), String(fd.get('reason') ?? '').trim() || 'Refunded by admin');
  revalidatePath('/admin/supplier');
  return done ? { ok: 'Refunded to the customer’s wallet.' } : { error: 'This order was already finished.' };
}

export async function toggleSupplierListing(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const { prisma } = await import('@/lib/db');
  const id = String(fd.get('id') ?? '');
  const show = fd.get('show') === '1';
  await prisma.listing.updateMany({ where: { id, supplier: { not: null } }, data: { active: show } });
  revalidatePath('/admin/supplier');
  return { ok: show ? 'Shown to customers.' : 'Hidden from customers.' };
}
