import type { ReactNode } from 'react';
import VisitTracker from '@/components/VisitTracker';

/** Seller shop pages: the seller's own header and footer (no marketplace header, banner or footer). */
export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <VisitTracker />
      {children}
    </>
  );
}
