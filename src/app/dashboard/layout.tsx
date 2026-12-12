import type { ReactNode } from 'react';
import AppShell from '@/components/AppShell';
import type { NavItem } from '@/components/SideNav';
import { requireUser } from '@/lib/auth';
import { displayBalance } from '@/lib/displayBalance';
import AnnouncementBar from '@/components/AnnouncementBar';
import BottomNav from '@/components/BottomNav';
import { currentMode } from '@/lib/mode';
import { tickReminders } from '@/lib/push';

const items: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'dashboard', exact: true },
  { href: '/dashboard/marketplace', label: 'Marketplace', icon: 'market' },
  { href: '/dashboard/orders', label: 'My orders', icon: 'myorders' },
  { href: '/dashboard/wallet', label: 'Wallet', icon: 'wallet' },
  { href: '/dashboard/referrals', label: 'Referrals', icon: 'gift' },
  { href: '/dashboard/api', label: 'API', icon: 'api' },
  { href: '/dashboard/support', label: 'Support', icon: 'support' },
  { href: '/dashboard/settings', label: 'Settings', icon: 'settings' },
];

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  await tickReminders(); // unpaid-order phone reminders (sent after the page loads)
  const mode = await currentMode(user);
  // Seller mode puts the shop first; buyer mode is the normal shopping dashboard
  const sellerNav: NavItem[] = [
    { href: '/dashboard/seller', label: 'Seller hub', icon: 'shop', exact: true },
    { href: '/dashboard/seller/listings', label: 'My listings', icon: 'tag' },
    { href: '/dashboard/seller/customers', label: 'My customers', icon: 'users' },
    ...items.slice(1),
  ];
  const base = mode === 'seller' ? sellerNav : items;
  const nav = user.role === 'ADMIN' ? [...base, { href: '/admin', label: 'Admin', icon: 'pool' } as NavItem] : base;
  return (
    <AppShell items={nav} user={user} balance={displayBalance(user)} badge={mode === 'seller' ? 'Seller' : 'Buyer'} homeHref={mode === 'seller' ? '/dashboard/seller' : '/dashboard'} banner={<AnnouncementBar />}>
      {children}
      <BottomNav home={mode === 'seller' ? '/dashboard/seller' : '/dashboard'} />
    </AppShell>
  );
}
