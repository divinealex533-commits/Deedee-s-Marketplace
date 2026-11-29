import { redirect } from 'next/navigation';
import { ArrowRight, ShoppingBag, Store } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { switchMode } from '@/app/actions/mode';

export const metadata = { title: 'Continue as' };

/** After login, sellers pick which side to open. */
export default async function ChooseModePage() {
  const user = await requireUser();
  if (user.accountType !== 'SELLER') redirect('/dashboard');
  const first = user.name.split(' ')[0];

  const card = (mode: 'buyer' | 'seller', title: string, text: string, Icon: typeof Store, tone: string) => (
    <form action={switchMode}>
      <input type="hidden" name="mode" value={mode} />
      <button type="submit" className="card group flex w-full items-center gap-4 p-5 text-left transition hover:-translate-y-0.5 hover:border-accent sm:p-6">
        <span className={`theme-fixed flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tone} text-white shadow-lg shadow-black/30`}><Icon className="h-7 w-7" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-xl font-bold text-white">{title}</span>
          <span className="block text-[15px] text-muted">{text}</span>
        </span>
        <ArrowRight className="h-5 w-5 shrink-0 text-accent-text transition group-hover:translate-x-1" aria-hidden="true" />
      </button>
    </form>
  );

  return (
    <div className="mx-auto max-w-xl space-y-6 py-6">
      <div className="text-center">
        <p className="text-muted">Welcome back, {first} 👋</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-white">How do you want to continue?</h1>
        <p className="mt-2 text-muted">You can switch any time from your dashboard.</p>
      </div>
      <div className="space-y-3">
        {card('seller', 'Continue as seller', 'Your shop, listings, earnings and withdrawals', Store, 'from-[#F59E0B] to-[#B45309]')}
        {card('buyer', 'Continue as buyer', 'Shop accounts, your orders and wallet', ShoppingBag, 'from-[#8B73FF] to-[#4A2FD6]')}
      </div>
    </div>
  );
}
