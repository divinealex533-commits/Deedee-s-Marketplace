import Link from 'next/link';
import { CheckCircle2, PlugZap } from 'lucide-react';
import { prisma } from '@/lib/db';
import { formatDate, naira, timeAgo } from '@/lib/format';
import { SITE_URL } from '@/lib/site';
import { getJosixConfig, SUPPLIER } from '@/lib/josix';
import ActionForm from '@/components/ActionForm';
import CopyButton from '@/components/CopyButton';
import {
  checkSupplierOrderAction, pasteSupplierLogins, refundSupplierOrderAction, saveSupplierSettings, supplierBalance, syncSupplier, toggleSupplierListing,
} from '@/app/actions/supplier';

export const metadata = { title: 'Supplier' };
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function SupplierPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const cfg = await getJosixConfig();
  const sampleRow = await prisma.setting.findUnique({ where: { key: 'josix-sample' } });
  let sample = '';
  try {
    sample = sampleRow ? JSON.stringify(JSON.parse(sampleRow.value), null, 2) : '';
  } catch {
    sample = '';
  }
  const priceCheck = await prisma.listing.findMany({
    where: { supplier: SUPPLIER, ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}) },
    orderBy: { title: 'asc' },
    take: 30,
    select: { id: true, title: true, price: true, supplierCost: true, supplierStock: true, active: true },
  });
  const [open, recent, counts] = await Promise.all([
    prisma.supplierOrder.findMany({
      where: { status: { in: ['PENDING', 'AWAITING_LOGINS'] } },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { name: true, phone: true } }, listing: { select: { title: true } } },
    }),
    prisma.supplierOrder.findMany({
      where: { status: { in: ['DELIVERED', 'REFUNDED'] } },
      orderBy: { updatedAt: 'desc' },
      take: 15,
      include: { user: { select: { name: true } }, listing: { select: { title: true } } },
    }),
    prisma.listing.aggregate({ where: { supplier: SUPPLIER }, _count: true, _sum: { supplierStock: true } }),
  ]);
  const profit = await prisma.supplierOrder.findMany({ where: { status: 'DELIVERED' }, select: { quantity: true, unitPrice: true, unitCost: true } });
  const earned = profit.reduce((a, o) => a + (o.unitPrice - o.unitCost) * o.quantity, 0);
  const webhookUrl = `${SITE_URL}/api/josix/webhook`;

  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Supplier: JosixLog</h1>
        <p className="mt-1 text-muted">
          JosixLog products show in your marketplace at their price + your markup. Customers pay from their wallet, the site buys from JosixLog with your JosixLog balance, and delivers the logins.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Status', value: cfg.enabled && cfg.apiKey ? 'On' : 'Off' },
          { label: 'Products imported', value: (counts._count ?? 0).toLocaleString() },
          { label: 'Your markup', value: naira(cfg.markup * 100) },
          { label: 'Earned from markup', value: naira(earned) },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-line bg-gradient-to-br from-panel to-panel2 p-4">
            <div className="text-sm text-muted">{s.label}</div>
            <div className="mt-1 font-display text-2xl font-bold text-white">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="conn" className="card p-6">
          <h2 id="conn" className="mb-1 flex items-center gap-2 text-lg font-semibold text-white"><PlugZap className="h-5 w-5 text-accent-text" aria-hidden="true" /> Connection</h2>
          <p className="mb-4 text-sm text-muted">Get your key on JosixLog → API access. Give it the scopes catalog:read, wallet:read, orders:read and orders:write.</p>
          <ActionForm action={saveSupplierSettings} submit="Save" pendingText="Checking key…">
            <div>
              <label htmlFor="apiKey" className="label">API key</label>
              <input id="apiKey" name="apiKey" type="password" autoComplete="off" placeholder={cfg.apiKey ? `Saved (${cfg.apiKey.slice(0, 10)}…). Paste a new one to replace it` : 'mapi_…'} className="input font-mono" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="markup" className="label">Markup per item (₦)</label>
                <input id="markup" name="markup" type="number" min={0} step={1} defaultValue={cfg.markup} className="input" />
              </div>
              <div>
                <label htmlFor="rate" className="label">Price rate (₦ per JosixLog unit)</label>
                <input id="rate" name="rate" type="number" min={0.01} step="any" defaultValue={cfg.rate} className="input" aria-describedby="rate-help" />
                <p id="rate-help" className="mt-1 text-[12px] text-muted">Fresh Proton Mail comes as 10 and costs ₦240, so 24. If JosixLog changes its prices, check one product and update this.</p>
              </div>
              <div>
                <label htmlFor="webhookSecret" className="label">Webhook secret (optional)</label>
                <input id="webhookSecret" name="webhookSecret" type="password" autoComplete="off" placeholder={cfg.webhookSecret ? 'Saved' : 'From JosixLog webhooks'} className="input font-mono" />
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-soft">
              <input type="checkbox" name="enabled" defaultChecked={cfg.enabled} className="h-4 w-4" /> Sell JosixLog products to customers
            </label>
          </ActionForm>
          <div className="mt-5 rounded-xl border border-line bg-panel2 p-4 text-sm">
            <div className="font-semibold text-white">Webhook URL (paste in JosixLog)</div>
            <div className="mt-1 flex items-center gap-2"><code className="min-w-0 truncate text-soft">{webhookUrl}</code><CopyButton value={webhookUrl} label="Webhook URL" /></div>
            <p className="mt-1 text-[13px] text-muted">Optional: lets JosixLog tell the site the moment an order is done.</p>
          </div>
        </section>

        <section aria-labelledby="sync" className="card space-y-5 p-6">
          <div>
            <h2 id="sync" className="text-lg font-semibold text-white">Products</h2>
            <p className="mt-1 text-sm text-muted">
              Sync to import new products and update prices and stock. It also runs automatically once a day.
              {cfg.lastSync ? ` Last sync ${timeAgo(new Date(cfg.lastSync))}: ${cfg.lastSyncNote}.` : ' Not synced yet.'}
            </p>
          </div>
          <ActionForm action={syncSupplier} submit="Sync products now" pendingText="Syncing… this can take a minute" />
          <ActionForm action={supplierBalance} submit="Check my JosixLog balance" pendingText="Checking…" buttonClass="btn btn-ghost w-full" />
          {sample && (
            <details className="rounded-xl border border-line">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-accent-text">What JosixLog sent (price check sample)</summary>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all border-t border-line p-4 text-[12px] text-soft">{sample}</pre>
            </details>
          )}
          <p className="text-[13px] text-muted">
            Keep your JosixLog wallet funded: if it runs out, customer orders fail and are refunded automatically.
            Hide any product you don’t want to sell in the Price check list below, and group them for customers in <Link href="/admin/categories" className="font-medium text-accent-text">Categories</Link>.
          </p>
        </section>
      </div>

      <section aria-labelledby="prices" className="card p-6">
        <h2 id="prices" className="text-lg font-semibold text-white">Price check</h2>
        <p className="mt-1 text-sm text-muted">JosixLog’s price, your price and your markup for each product. Tap a product to see it as a customer does.</p>
        <form className="mt-4 flex gap-2" role="search">
          <label htmlFor="pq" className="sr-only">Search products</label>
          <input id="pq" name="q" defaultValue={q} placeholder="Search, e.g. Facebook" className="input" />
          <button type="submit" className="btn btn-primary">Search</button>
        </form>
        {priceCheck.length ? (
          <div className="table-wrap mt-4">
            <table className="data-table min-w-[760px]">
              <thead><tr><th scope="col">Product</th><th scope="col">JosixLog price</th><th scope="col">Your price</th><th scope="col">Your markup</th><th scope="col">Stock</th><th scope="col">Customers see it</th></tr></thead>
              <tbody>
                {priceCheck.map((l) => {
                  const mk = l.price - (l.supplierCost ?? 0);
                  return (
                    <tr key={l.id}>
                      <td>
                        <Link href={`/dashboard/marketplace/${l.id}`} className="font-medium text-white hover:text-accent-text">{l.title}</Link>
                        {!l.active && <span className="badge ml-2 bg-line text-soft">Hidden</span>}
                      </td>
                      <td className="text-soft">{naira(l.supplierCost ?? 0)}</td>
                      <td className="font-semibold text-white">{naira(l.price)}</td>
                      <td className={mk === cfg.markup * 100 ? 'font-semibold text-success' : 'font-semibold text-warn'}>+{naira(mk)}</td>
                      <td className="text-soft">{l.supplierStock}</td>
                      <td>
                        <ActionForm action={toggleSupplierListing} submit={l.active ? 'Hide' : 'Show'} pendingText="…" buttonClass={l.active ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={l.id} />
                          <input type="hidden" name="show" value={l.active ? '0' : '1'} />
                        </ActionForm>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 text-muted">{q ? 'No products match that.' : 'No products yet. Tap Sync products now.'}</p>
        )}
        <p className="mt-3 text-[13px] text-muted">Showing up to 30. Green markup = matches your setting. If you change the markup, sync again to update prices.</p>
      </section>

      <section aria-labelledby="open">
        <h2 id="open" className="mb-3 text-xl font-semibold text-white">Orders needing attention ({open.length})</h2>
        {open.length ? (
          <div className="space-y-4">
            {open.map((o) => (
              <article key={o.id} className="card space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-white">{o.quantity} × {o.listing.title}</div>
                    <div className="text-sm text-muted">{o.user.name} · {o.user.phone} · {timeAgo(o.createdAt)}</div>
                    <div className="mt-1 text-[13px] text-muted">
                      Customer paid {naira(o.unitPrice * o.quantity)} · JosixLog order: {o.supplierOrderId ?? 'none (no reply)'}{o.note ? ` · ${o.note}` : ''}
                    </div>
                  </div>
                  <span className={`badge ${o.status === 'PENDING' ? 'bg-[#3D2E0A] text-warn' : 'bg-[#10294A] text-[#7DB8FF]'}`}>
                    {o.status === 'PENDING' ? 'Waiting for JosixLog' : 'Paste the logins'}
                  </span>
                </div>
                <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
                  <ActionForm action={pasteSupplierLogins} submit="Deliver these logins" pendingText="Delivering…" resetOnOk>
                    <input type="hidden" name="id" value={o.id} />
                    <label htmlFor={`l-${o.id}`} className="label">Logins from your JosixLog dashboard (one per line)</label>
                    <textarea id={`l-${o.id}`} name="logins" rows={3} placeholder="login:password" className="input font-mono text-sm" />
                  </ActionForm>
                  <div className="space-y-3">
                    <ActionForm action={checkSupplierOrderAction} submit="Check JosixLog again" pendingText="Checking…" buttonClass="btn btn-ghost w-full">
                      <input type="hidden" name="id" value={o.id} />
                    </ActionForm>
                    <ActionForm action={refundSupplierOrderAction} submit="Refund the customer" pendingText="Refunding…" buttonClass="btn btn-danger w-full" className="space-y-2">
                      <input type="hidden" name="id" value={o.id} />
                      <input name="reason" placeholder="Reason (optional)" className="input" />
                    </ActionForm>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="card flex items-center gap-2 p-6 text-muted"><CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" /> Nothing waiting. Supplier orders are being delivered automatically.</p>
        )}
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="recent" className="card p-6">
          <h2 id="recent" className="mb-3 text-lg font-semibold text-white">Recent supplier orders</h2>
          <ul>
            {recent.map((o) => (
              <li key={o.id} className="flex items-center gap-3 border-t border-line py-3 text-sm first:border-t-0">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-white">{o.quantity} × {o.listing.title}</div>
                  <div className="text-muted">{o.user.name} · {formatDate(o.updatedAt)}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-white">{naira(o.unitPrice * o.quantity)}</div>
                  <span className={`badge ${o.status === 'DELIVERED' ? 'bg-[#0F3B2C] text-success' : 'bg-line text-soft'}`}>{o.status === 'DELIVERED' ? `Delivered · +${naira((o.unitPrice - o.unitCost) * o.quantity)}` : 'Refunded'}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
