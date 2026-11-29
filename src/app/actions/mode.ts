'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { MODE_COOKIE } from '@/lib/mode';

/** Sellers switch between buying and selling. Buyers are sent to become a seller. */
export async function switchMode(fd: FormData) {
  const user = await requireUser();
  const mode = fd.get('mode') === 'buyer' ? 'buyer' : 'seller';
  if (mode === 'seller' && user.accountType !== 'SELLER') redirect('/dashboard/seller');
  (await cookies()).set(MODE_COOKIE, mode, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production' });
  revalidatePath('/dashboard', 'layout');
  redirect(mode === 'seller' ? '/dashboard/seller' : '/dashboard');
}
