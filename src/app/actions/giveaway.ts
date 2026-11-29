'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { getGiveawayConfig, saveGiveawayConfig } from '@/lib/giveaway';
import type { FormState } from './types';

function refresh() {
  revalidateTag('giveaway');
  revalidatePath('/giveaway');
  revalidatePath('/admin/giveaway');
}

export async function saveGiveawaySettings(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const c = await getGiveawayConfig();
  const start = String(fd.get('start') ?? '');
  const end = String(fd.get('end') ?? '');
  const minReferrals = Math.floor(Number(fd.get('minReferrals')));
  const minDeposit = Math.floor(Number(fd.get('minDeposit')));
  const prizes = [0, 1, 2].map((i) => String(fd.get(`prize${i}`) ?? '').trim().slice(0, 60)) as [string, string, string];
  const title = String(fd.get('title') ?? '').trim().slice(0, 80) || c.title;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return { error: 'Pick a start and end date.' };
  if (end < start) return { error: 'The end date must be after the start date.' };
  if (!(minReferrals >= 1 && minReferrals <= 100000)) return { error: 'Enter how many qualified referrals are needed, e.g. 200.' };
  if (!(minDeposit >= 0 && minDeposit <= 10_000_000)) return { error: 'Enter the minimum deposit in naira, e.g. 10000.' };
  if (prizes.some((p) => !p)) return { error: 'Name all three prizes.' };
  await saveGiveawayConfig({
    ...c,
    title,
    enabled: fd.get('enabled') === 'on',
    // Dates are Lagos time: the whole start day to the end of the end day
    start: `${start}T00:00:00+01:00`,
    end: `${end}T23:59:59+01:00`,
    minReferrals,
    minDeposit,
    prizes,
  });
  refresh();
  return { ok: 'Giveaway saved.' };
}

/** Disqualify (or restore) one referred account, e.g. a fake or self-referred sign-up. */
export async function toggleGiveawayExclude(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(fd.get('id') ?? '');
  if (!id) return { error: 'Missing account.' };
  const c = await getGiveawayConfig();
  const out = c.excluded.includes(id);
  await saveGiveawayConfig({ ...c, excluded: out ? c.excluded.filter((x) => x !== id) : [...c.excluded, id] });
  refresh();
  return { ok: out ? 'Counted again.' : 'Removed from the giveaway count.' };
}
