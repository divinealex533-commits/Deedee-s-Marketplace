'use client';

import { Lock } from 'lucide-react';
import ActionForm from '@/components/ActionForm';
import { payWithPaystack } from '@/app/actions/checkout';

export default function PaystackPay({ checkoutId, label }: { checkoutId: string; label: string }) {
  return (
    <ActionForm action={payWithPaystack} submit={<><Lock className="h-[18px] w-[18px]" aria-hidden="true" /> {label}</>} pendingText="Opening Paystack…" buttonClass="btn btn-primary w-full py-4 text-base shadow-lg shadow-accent/30">
      <input type="hidden" name="checkoutId" value={checkoutId} />
    </ActionForm>
  );
}
