'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import type { FormState } from './types';

export async function approveApiKey(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const r = await prisma.apiKey.updateMany({ where: { id: String(fd.get('id') ?? ''), approved: false, rejectedAt: null, revokedAt: null }, data: { approved: true } });
  revalidatePath('/admin/api-keys');
  return r.count ? { ok: 'Approved. The key works now.' } : { error: 'This key was already handled.' };
}

export async function rejectApiKey(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const r = await prisma.apiKey.updateMany({ where: { id: String(fd.get('id') ?? ''), approved: false, rejectedAt: null }, data: { rejectedAt: new Date() } });
  revalidatePath('/admin/api-keys');
  return r.count ? { ok: 'Rejected. The key will never work.' } : { error: 'This key was already handled.' };
}

export async function adminRevokeApiKey(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const r = await prisma.apiKey.updateMany({ where: { id: String(fd.get('id') ?? ''), revokedAt: null }, data: { revokedAt: new Date() } });
  revalidatePath('/admin/api-keys');
  return r.count ? { ok: 'Revoked. The key stopped working.' } : { error: 'Already revoked.' };
}
