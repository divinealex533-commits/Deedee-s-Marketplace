import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getShop, shopDisplayName, shopLinks } from '@/lib/shop';
import LoginForm from '@/app/(auth)/login/LoginForm';
import AuthCard from '../AuthCard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Log in' };

export default async function ShopLoginPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ next?: string }> }) {
  const [{ slug }, { next }] = await Promise.all([params, searchParams]);
  const shop = await getShop(slug);
  if (!shop?.shopSlug) notFound();
  const L = shopLinks(shop.shopSlug);
  const back = next && next.startsWith(`${L.home}/`) ? next : L.products;
  if (await getSession()) redirect(back);
  return (
    <AuthCard shop={shop} title="Welcome back" subtitle={`Log in to shop ${shopDisplayName(shop)}.`}>
      <LoginForm next={back} signupHref={L.signup(back)} />
    </AuthCard>
  );
}
