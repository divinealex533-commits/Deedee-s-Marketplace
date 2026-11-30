'use client';

import { useState } from 'react';
import { Lock } from 'lucide-react';
import ActionForm from '@/components/ActionForm';
import { fundWithPaystack } from '@/app/actions/wallet';

const QUICK = [1000, 5000, 10000, 20000];

/** Mirrors topupCharge() in lib/paystack: Paystack's fee is shown before paying. */
function charge(credit: number) {
  const k = credit * 100;
  const withHundred = k >= 250000 ? k + 10000 : k;
  let c = Math.ceil(withHundred / (1 - 0.015));
  if (c - k > 200000) c = k + 200000;
  return c / 100;
}
const naira = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;

export default function PaystackTopup() {
  const [amount, setAmount] = useState(5000);
  const valid = amount >= 500;
  const total = valid ? charge(amount) : 0;
  return (
    <ActionForm action={fundWithPaystack} submit={<><Lock className="h-[18px] w-[18px]" aria-hidden="true" /> Pay {valid ? naira(total) : ''} with Paystack</>} pendingText="Opening Paystack…" buttonClass="btn btn-primary w-full py-4 text-base shadow-lg shadow-accent/30">
      <div>
        <label htmlFor="topup" className="label">Amount to add (₦)</label>
        <input id="topup" name="amount" type="number" inputMode="numeric" min={500} max={1000000} step={1} required value={amount || ''} onChange={(e) => setAmount(Math.floor(Number(e.target.value) || 0))} className="input text-lg font-semibold" />
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button key={q} type="button" onClick={() => setAmount(q)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${amount === q ? 'border-accent bg-accent text-white' : 'border-line2 text-soft hover:border-accent'}`}>{naira(q)}</button>
          ))}
        </div>
      </div>
      {valid && (
        <dl className="space-y-1.5 rounded-xl border border-line bg-panel2 p-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Added to your wallet</dt><dd className="font-semibold text-white">{naira(amount)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Paystack fee</dt><dd className="text-soft">{naira(total - amount)}</dd></div>
          <div className="flex justify-between border-t border-line pt-1.5"><dt className="font-semibold text-white">You pay</dt><dd className="font-bold text-white">{naira(total)}</dd></div>
        </dl>
      )}
    </ActionForm>
  );
}
