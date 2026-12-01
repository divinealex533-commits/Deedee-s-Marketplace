import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getShop, shopDisplayName, shopLinks } from '@/lib/shop';
import SignupForm from '@/app/(auth)/signup/SignupForm';
import AuthCard from '../AuthCard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Create account' };

export default async function ShopSignupPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ next?: string }> }) {
  const [{ slug }, { next }] = await Promise.all([params, searchParams]);
  const shop = await getShop(slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  const back = next && next.startsWith(`${L.home}/`) ? next : L.products;
  if (await getSession()) redirect(back);
  return (
    <AuthCard shop={shop} title="Create your free account" subtitle={`Takes less than a minute. Then shop ${shopDisplayName(shop)}.`}>
      <SignupForm referral={shop.referralCode} next={back} buyerOnly loginHref={L.login(back)} />
    </AuthCard>
  );
}
