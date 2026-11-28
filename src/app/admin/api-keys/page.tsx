import { prisma } from '@/lib/db';
import { formatDate, naira, timeAgo } from '@/lib/format';
import ActionForm from '@/components/ActionForm';
import { adminRevokeApiKey, approveApiKey, rejectApiKey } from '@/app/actions/apikeys-admin';

export const metadata = { title: 'API keys' };
export const dynamic = 'force-dynamic';

export default async function ApiKeysAdminPage() {
  const [pending, active] = await Promise.all([
    prisma.apiKey.findMany({
      where: { approved: false, rejectedAt: null, revokedAt: null },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { name: true, email: true, phone: true, balance: true, createdAt: true, _count: { select: { orders: true } } } } },
    }),
    prisma.apiKey.findMany({
      where: { approved: true, revokedAt: null, rejectedAt: null },
      orderBy: [{ lastUsedAt: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);

  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold text-white">API keys</h1>
        <p className="mt-1 text-muted">Customers request keys to connect their own sites. A key only works after you approve it.</p>
      </div>

      <section aria-labelledby="pending">
        <h2 id="pending" className="mb-3 text-xl font-semibold text-white">Waiting for approval ({pending.length})</h2>
        {pending.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {pending.map((k) => (
              <article key={k.id} className="card space-y-4 p-5">
                <div>
                  <div className="font-semibold text-white">{k.user.name} <span className="font-normal text-muted">· {k.user.email}</span></div>
                  <div className="text-[13px] text-muted">{k.user.phone} · joined {timeAgo(k.user.createdAt)} · {k.user._count.orders} order{k.user._count.orders === 1 ? '' : 's'} · wallet {naira(k.user.balance)}</div>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted">Key name</dt><dd className="text-white">{k.name}</dd>
                  <dt className="text-muted">Will use it for</dt><dd className="break-words text-white">{k.purpose || '—'}</dd>
                  <dt className="text-muted">Requested</dt><dd className="text-soft">{formatDate(k.createdAt)}</dd>
                </dl>
                <div className="grid gap-2 sm:grid-cols-2">
                  <ActionForm action={approveApiKey} submit="Approve" pendingText="Approving…"><input type="hidden" name="id" value={k.id} /></ActionForm>
                  <ActionForm action={rejectApiKey} submit="Reject" pendingText="Rejecting…" buttonClass="btn btn-danger w-full"><input type="hidden" name="id" value={k.id} /></ActionForm>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="card p-6 text-muted">No keys waiting.</p>
        )}
      </section>

      <section aria-labelledby="active" className="card p-6">
        <h2 id="active" className="mb-4 text-lg font-semibold text-white">Active keys ({active.length})</h2>
        {active.length ? (
          <ul>
            {active.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-white">{k.user.name} · {k.name}</div>
                  <div className="font-mono text-[12px] text-muted">{k.prefix}•••• · {k.lastUsedAt ? `last used ${timeAgo(k.lastUsedAt)}` : 'never used'}</div>
                </div>
                <ActionForm action={adminRevokeApiKey} submit="Revoke" pendingText="…" buttonClass="btn btn-danger btn-sm" className="flex items-center gap-2"><input type="hidden" name="id" value={k.id} /></ActionForm>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">No active keys.</p>
        )}
      </section>
    </>
  );
}
