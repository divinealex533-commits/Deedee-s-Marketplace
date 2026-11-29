import { cookies } from 'next/headers';

export const MODE_COOKIE = 'dd-mode';
export type Mode = 'buyer' | 'seller';

/** Which side a seller is using right now (buyers are always "buyer"). */
export async function currentMode(user: { accountType: string }): Promise<Mode> {
  if (user.accountType !== 'SELLER') return 'buyer';
  const v = (await cookies()).get(MODE_COOKIE)?.value;
  return v === 'buyer' ? 'buyer' : 'seller';
}
