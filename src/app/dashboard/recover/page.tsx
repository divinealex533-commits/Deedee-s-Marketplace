import Link from 'next/link';
import { ArrowLeft, LifeBuoy, Mail, Receipt, Search } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import ActionForm from '@/components/ActionForm';
import { SupportBox } from '@/components/SupportBox';
import { recoverMyPayment } from '@/app/actions/checkout';

export const metadata = { title: 'Recover a payment' };

export default async function RecoverPage() {
  const user = await requireUser();
  return (
    <>
      <Link href="/dashboard/orders" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:text-white"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> My orders</Link>
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent/15"><LifeBuoy className="h-7 w-7 text-accent-text" aria-hidden="true" /></span>
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Recover a payment</h1>
          <p className="mt-1 text-muted">Paid by card, transfer or USSD on Paystack but didn’t get your order? We’ll find it and deliver it.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="by-email" className="card p-6">
          <h2 id="by-email" className="flex items-center gap-2 text-lg font-semibold text-white"><Mail className="h-5 w-5 text-accent-text" aria-hidden="true" /> Quick check</h2>
          <p className="mt-1 text-sm text-muted">We’ll look up every Paystack payment made with <strong className="text-white">{user.email}</strong> in the last 60 days and deliver anything missing.</p>
          <div className="mt-4">
            <ActionForm action={recoverMyPayment} submit={<><Search className="h-4 w-4" aria-hidden="true" /> Check my payments</>} pendingText="Checking with Paystack…">
              <input type="hidden" name="reference" value="" />
            </ActionForm>
          </div>
        </section>

        <section aria-labelledby="by-ref" className="card p-6">
          <h2 id="by-ref" className="flex items-center gap-2 text-lg font-semibold text-white"><Receipt className="h-5 w-5 text-accent-text" aria-hidden="true" /> Use your reference</h2>
          <p className="mt-1 text-sm text-muted">Find it on your Paystack receipt (email or SMS) or your bank app. It starts with <span className="font-mono text-white">DD</span>, like <span className="font-mono text-white">DD7K2QXM-M3ABC</span>. Your order code (e.g. DD7K2QXM) also works.</p>
          <div className="mt-4">
            <ActionForm action={recoverMyPayment} submit="Recover payment" pendingText="Checking with Paystack…">
              <div>
                <label htmlFor="ref" className="label">Paystack reference or order code</label>
                <input id="ref" name="reference" required autoComplete="off" spellCheck={false} placeholder="DD7K2QXM-M3ABC" className="input font-mono uppercase" />
              </div>
            </ActionForm>
          </div>
        </section>
      </div>

      <p className="text-sm text-muted">Paid by bank transfer to our account instead? Open the order in <Link href="/dashboard/orders" className="font-semibold text-accent-text">My orders</Link> and upload your receipt.</p>
      <SupportBox title="Still missing?" message="Hi, I paid on Paystack but didn’t get my order. My reference is: " />
    </>
  );
}
