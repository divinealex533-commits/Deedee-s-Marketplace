import CheckoutView from './CheckoutView';

export const metadata = { title: 'Checkout' };

export default async function CheckoutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string; payerror?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  return <CheckoutView id={id} sp={sp} links={{ orders: '/dashboard/orders', buyAgain: (l) => `/dashboard/marketplace/${l}` }} />;
}
