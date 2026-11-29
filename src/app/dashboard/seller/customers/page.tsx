import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Crown, Repeat, Users, Wallet } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate, naira, timeAgo } from '@/lib/format';
import { sellerCustomers } from '@/lib/sellerStats';
import { SITE_URL } from '@/lib/site';
import CopyButton from '@/components/CopyButton';

export const metadata = { title: 'My customers' };
export const dynamic = 'force-dynamic';

export default async function SellerCustomersPage({ searchParams }: { searchParams: Promise<{ sort?: string; q?: string }> }) {
  const user = await requireUser();
  if (user.accountType !== 'SELLER') redirect('/dashboard/seller');
  const sp = await searchParams;
  const all = await sellerCustomers(user.id);
  const q = (sp.q ?? '').trim().toLowerCase();
  const sort = sp.sort === 'recent' ? 'recent' : sp.sort === 'orders' ? 'orders' : 'spent';
  const list = all
    .filter((c) => !q || c.name.toLowerCase().includes(q))
    .sort((a, b) => (sort === 'recent' ? b.last.getTime() - a.last.getTime() : sort === 'orders' ? b.orders - a.orders : b.spent - a.spent));
  const totalSpent = all.reduce((a, c) => a + c.spent, 0);
  const totalOrders = all.reduce((a, c) => a + c.orders, 0);
  const repeat = all.filter((c) => c.orders > 1).length;
  const monthAgo = Date.now() - 30 * 86_400_000;
  const newThisMonth = all.filter((c) => c.first.getTime() >= monthAgo).length;
  const shopLink = user.shopSlug ? `${SITE_URL}/shop/${user.shopSlug}` : null;
  const tab = (k: string, label: string) => (
    <Link
      href={`/dashboard/seller/customers?sort=${k}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
      aria-current={sort === k ? 'page' : undefined}
      className={`rounded-full border px-3.5 py-2 text-sm font-semibold ${sort === k ? 'border-accent bg-accent text-white' : 'border-line2 text-soft hover:border-accent'}`}
    >
      {label}
    </Link>
  );

  return (
    <>
      <Link href="/dashboard/seller" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:text-white"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Seller hub</Link>
      <div>
        <h1 className="font-display text-3xl font-bold text-white">My customers</h1>
        <p className="mt-1 text-muted">Everyone who has bought from your shop. Names are shortened to keep buyers’ details private.</p>
      </div>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: Users, label: 'Customers', value: all.length.toLocaleString(), sub: `${newThisMonth} new in 30 days` },
          { icon: Repeat, label: 'Came back', value: repeat.toLocaleString(), sub: all.length ? `${Math.round((repeat / all.length) * 100)}% bought again` : '–' },
          { icon: Wallet, label: 'Total sales', value: naira(totalSpent), sub: `${totalOrders} order${totalOrders === 1 ? '' : 's'}` },
          { icon: Crown, label: 'Average order', value: naira(totalOrders ? totalSpent / totalOrders : 0), sub: 'Per order' },
        ].map(({ icon: Icon, label, value, sub }) => (
          <div key={label} className="card p-4">
            <Icon className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <div className="mt-2 truncate font-display text-2xl font-bold text-white">{value}</div>
            <div className="text-[13px] text-muted">{label} · {sub}</div>
          </div>
        ))}
      </section>

      <section aria-labelledby="list" className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="list" className="text-lg font-semibold text-white">Customers</h2>
          <div className="flex flex-wrap gap-2">{tab('spent', 'Top spenders')}{tab('orders', 'Most orders')}{tab('recent', 'Most recent')}</div>
        </div>
        <form action="/dashboard/seller/customers" className="mt-4 flex gap-2">
          <input type="hidden" name="sort" value={sort} />
          <label htmlFor="cq" className="sr-only">Search customers</label>
          <input id="cq" name="q" defaultValue={sp.q ?? ''} placeholder="Search by name" className="input flex-1" />
          <button type="submit" className="btn btn-ghost">Search</button>
        </form>

        {list.length ? (
          <ul className="mt-4 space-y-2">
            {list.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel2 p-3">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-bold ${i < 3 && sort === 'spent' ? 'bg-[#FCD34D] text-[#3A2A00]' : 'bg-accent/15 text-accent-text'}`}>{c.name.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-[1_1_180px]">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    {c.name}
                    {c.orders > 1 && <span className="badge bg-[#0F3B2C] text-success">Repeat</span>}
                    {c.first.getTime() >= monthAgo && c.orders === 1 && <span className="badge bg-accent/15 text-accent-text">New</span>}
                  </div>
                  <div className="truncate text-[12px] text-muted">Last bought {timeAgo(c.last)}: {c.lastItem}</div>
                </div>
                <div className="grid grid-cols-3 gap-4 text-right">
                  <div><div className="font-semibold text-white">{c.orders}</div><div className="text-[11px] text-muted">Orders</div></div>
                  <div><div className="font-semibold text-white">{naira(c.spent)}</div><div className="text-[11px] text-muted">Spent</div></div>
                  <div><div className="font-semibold text-white">{formatDate(c.first).split(',')[0]}</div><div className="text-[11px] text-muted">First order</div></div>
                </div>
                {c.refunded > 0 && <div className="w-full text-[12px] text-warn">{c.refunded} refunded order{c.refunded === 1 ? '' : 's'}</div>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-line2 p-8 text-center">
            <Users className="mx-auto h-9 w-9 text-accent-text" aria-hidden="true" />
            <p className="mt-3 font-semibold text-white">{q ? `No customer named “${sp.q}”` : 'No customers yet'}</p>
            <p className="mt-1 text-muted">Share your shop link to bring in your first buyers.</p>
            {shopLink && (
              <div className="mx-auto mt-4 flex max-w-md items-center gap-2 rounded-xl border border-line bg-ink px-3 py-2">
                <code className="min-w-0 flex-1 truncate text-sm text-soft">{shopLink}</code>
                <CopyButton value={shopLink} label="Shop link" />
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
