'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { readImage } from '@/lib/image';
import { rateLimit } from '@/lib/ratelimit';
import type { FormState } from './types';

export async function uploadAvatar(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!rateLimit(`avatar:${user.id}`, 10, 60 * 60 * 1000)) return { error: 'Too many uploads. Try again later.' };
  const img = await readImage(fd.get('photo'), 2 * 1024 * 1024);
  if ('error' in img) return { error: img.error };
  if (!img.image) return { error: 'Choose a photo first.' };
  await prisma.$transaction([
    prisma.userAvatar.upsert({ where: { userId: user.id }, create: { userId: user.id, ...img.image }, update: img.image }),
    prisma.user.update({ where: { id: user.id }, data: { avatarAt: new Date() } }),
  ]);
  revalidatePath('/', 'layout');
  return { ok: 'Photo updated.' };
}

export async function removeAvatar(_: FormState): Promise<FormState> {
  const user = await requireUser();
  await prisma.$transaction([
    prisma.userAvatar.deleteMany({ where: { userId: user.id } }),
    prisma.user.update({ where: { id: user.id }, data: { avatarAt: null } }),
  ]);
  revalidatePath('/', 'layout');
  return { ok: 'Photo removed.' };
}
