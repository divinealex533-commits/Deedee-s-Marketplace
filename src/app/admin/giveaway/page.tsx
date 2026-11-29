import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Download, Gift, Search, Trophy, Users } from 'lucide-react';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { formatDate, naira } from '@/lib/format';
import ActionForm from '@/components/ActionForm';
import { getGiveawayConfig, giveawayLeaderboard, giveawayPhase, referredBy } from '@/lib/giveaway';
import { saveGiveawaySettings, toggleGiveawayExclude } from '@/app/actions/giveaway';

export const metadata = { title: 'Giveaway' };
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MEDAL = ['🥇', '🥈', '🥉'];

export default async function GiveawayAdminPage({ searchParams }: { searchParams: Promise<{ q?: string; u?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const c = await getGiveawayConfig();
  const phase = giveawayPhase(c);
  const board = await giveawayLeaderboard(c, 100);
  const totals = board.reduce((a, r) => ({ invited: a.invited + r.invited, qualified: a.qualified + r.qualified, deposits: a.deposits + r.deposits }), { invited: 0, qualified: 0, deposits: 0 });
  const eligible = board.filter((r) => r.qualified >= c.minReferrals);

  // Checker: find a referrer by email, phone, referral code or name
  const q = (sp.q ?? '').trim();
  const found = q
    ? await prisma.user.findMany({
        where: { OR: [{ email: { contains: q, mode: 'insensitive' } }, { phone: { contains: q.replace(/\D/g, '') || q } }, { referralCode: { equals: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] },
        take: 8,
        select: { id: true, name: true, email: true, phone: true, referralCode: true },
      })
    : [];
  const selectedId = sp.u ?? (found.length === 1 ? found[0]!.id : undefined);
  const selected = selectedId ? await prisma.user.findUnique({ where: { id: selectedId }, select: { id: true, name: true, email: true, phone: true, referralCode: true, referredBy: { select: { name: true, email: true } } } }) : null;
  const detail = selected ? await referredBy(c, selected.id) : [];
  const selRow = selected ? (await giveawayLeaderboard(c, 1, selected.id))[0] : undefined;
  const selRank = selected ? board.findIndex((r) => r.userId === selected.id) + 1 : 0;

  const day = (iso: string) => iso.slice(0, 10);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-white"><Gift className="h-7 w-7 text-accent-text" aria-hidden="true" /> Giveaway checker</h1>
          <p className="mt-1 text-muted">
            A referral counts when the friend signs up with the link between {formatDate(new Date(c.start))} and {formatDate(new Date(c.end))}, and deposits at least {naira(c.minDeposit * 100)} in that time. {c.minReferrals} counted referrals to qualify; top 3 win.
          </p>
        </div>
        <div className="flex gap-2">
          <a href="/api/admin/giveaway.csv" className="btn btn-ghost"><Download className="h-4 w-4" aria-hidden="true" /> Download CSV</a>
          <Link href="/giveaway" className="btn btn-ghost">Public page</Link>
        </div>
      </div>

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Status', value: !c.enabled ? 'Off' : phase === 'live' ? 'Live' : phase === 'upcoming' ? 'Not started' : 'Ended', icon: Gift },
          { label: 'People referred', value: totals.invited.toLocaleString(), icon: Users },
          { label: `Counted (≥ ${naira(c.minDeposit * 100)})`, value: totals.qualified.toLocaleString(), icon: CheckCircle2 },
          { label: `Reached ${c.minReferrals}`, value: eligible.length.toLocaleString(), icon: Trophy },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="card p-4">
            <Icon className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <div className="mt-2 font-display text-2xl font-bold text-white">{value}</div>
            <div className="text-[13px] text-muted">{label}</div>
          </div>
        ))}
      </section>

      {/* ── Checker ── */}
      <section aria-labelledby="check" className="card p-6">
        <h2 id="check" className="text-lg font-semibold text-white">Check a referrer</h2>
        <p className="mt-1 text-sm text-muted">Search by email, phone number, referral code or name to see everyone they referred and how much each deposited.</p>
        <form action="/admin/giveaway" className="mt-4 flex gap-2">
          <label htmlFor="gq" className="sr-only">Search</label>
          <input id="gq" name="q" defaultValue={q} placeholder="e.g. 0803… or name@gmail.com or AB12CD" className="input flex-1" />
          <button type="submit" className="btn btn-primary"><Search className="h-4 w-4" aria-hidden="true" /> Check</button>
        </form>
        {q && found.length === 0 && <p className="mt-3 text-sm text-muted">No account matches “{q}”.</p>}
        {found.length > 1 && !sp.u && (
          <ul className="mt-3 space-y-2">
            {found.map((f) => (
              <li key={f.id}>
                <Link href={`/admin/giveaway?q=${encodeURIComponent(q)}&u=${f.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel2 px-4 py-3 hover:border-accent">
                  <span className="font-semibold text-white">{f.name}</span>
                  <span className="text-[13px] text-muted">{f.email} · {f.phone} · code {f.referralCode}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {selected && (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line2 bg-panel2 p-4">
              <div className="min-w-0 flex-1">
                <div className="text-lg font-semibold text-white">{selected.name}</div>
                <div className="text-[13px] text-muted">{selected.email} · {selected.phone} · code <span className="font-mono">{selected.referralCode}</span></div>
                {selected.referredBy && <div className="text-[13px] text-muted">Was referred by {selected.referredBy.name} ({selected.referredBy.email})</div>}
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div><div className="font-display text-xl font-bold text-white">{selRow?.invited ?? 0}</div><div className="text-[12px] text-muted">Referred</div></div>
                <div><div className="font-display text-xl font-bold text-success">{selRow?.qualified ?? 0}</div><div className="text-[12px] text-muted">Counted</div></div>
                <div><div className="font-display text-xl font-bold text-white">{selRank > 0 ? `#${selRank}` : '–'}</div><div className="text-[12px] text-muted">Rank</div></div>
              </div>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-line" role="img" aria-label={`${selRow?.qualified ?? 0} of ${c.minReferrals} counted referrals`}>
              <div className="h-full rounded-full bg-gradient-to-r from-accent to-success" style={{ width: `${Math.min(100, ((selRow?.qualified ?? 0) / c.minReferrals) * 100)}%` }} />
            </div>
            <p className="text-sm text-muted">
              {selRow?.qualified ?? 0} of {c.minReferrals} counted referrals · their referrals deposited {naira(selRow?.deposits ?? 0)} in total
            </p>

            {detail.length ? (
              <div className="overflow-x-auto rounded-2xl border border-line">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-panel2 text-muted">
                    <tr><th scope="col" className="px-4 py-3">Referred person</th><th scope="col" className="px-4 py-3">Joined</th><th scope="col" className="px-4 py-3">Deposited</th><th scope="col" className="px-4 py-3">Counts?</th><th scope="col" className="px-4 py-3">Checks</th><th scope="col" className="px-4 py-3"><span className="sr-only">Action</span></th></tr>
                  </thead>
                  <tbody>
                    {detail.map((d) => (
                      <tr key={d.id} className="border-t border-line align-top">
                        <td className="px-4 py-3"><div className="font-medium text-white">{d.name}</div><div className="text-[12px] text-muted">{d.email} · {d.phone}</div>{d.senders.length > 0 && <div className="text-[12px] text-muted">Paid as: {d.senders.join(', ')}</div>}</td>
                        <td className="px-4 py-3 text-soft">{formatDate(d.createdAt)}</td>
                        <td className="px-4 py-3 font-semibold text-white">{naira(d.deposited)}</td>
                        <td className="px-4 py-3">
                          {d.excluded ? <span className="badge bg-[#3A1520] text-danger">Removed</span> : d.qualified ? <span className="badge bg-[#0F3B2C] text-success">Counts</span> : <span className="badge bg-line text-soft">Not yet</span>}
                        </td>
                        <td className="px-4 py-3">
                          {d.flags.length ? (
                            <ul className="space-y-1">{d.flags.map((f) => <li key={f} className="flex items-start gap-1.5 text-[12px] text-warn"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{f}</li>)}</ul>
                          ) : <span className="text-[12px] text-muted">No issues</span>}
                        </td>
                        <td className="px-4 py-3">
                          <ActionForm action={toggleGiveawayExclude} submit={d.excluded ? 'Count again' : 'Remove'} pendingText="…" buttonClass={d.excluded ? 'btn btn-ghost btn-sm' : 'btn btn-danger btn-sm'} className="">
                            <input type="hidden" name="id" value={d.id} />
                          </ActionForm>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted">Nobody has signed up with their link during the giveaway yet.</p>
            )}
          </div>
        )}
      </section>

      {/* ── Leaderboard ── */}
      <section aria-labelledby="board" className="card p-6">
        <h2 id="board" className="text-lg font-semibold text-white">Leaderboard</h2>
        {board.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-muted">
                <tr><th scope="col" className="py-2 pr-3">#</th><th scope="col" className="py-2 pr-3">Referrer</th><th scope="col" className="py-2 pr-3">Referred</th><th scope="col" className="py-2 pr-3">Counted</th><th scope="col" className="py-2 pr-3">Their deposits</th><th scope="col" className="py-2 pr-3">Prize</th></tr>
              </thead>
              <tbody>
                {board.map((r, i) => {
                  const ok = r.qualified >= c.minReferrals;
                  const prizeIdx = eligible.findIndex((e) => e.userId === r.userId);
                  return (
                    <tr key={r.userId} className="border-t border-line">
                      <td className="py-3 pr-3 font-semibold text-white">{i < 3 ? MEDAL[i] : i + 1}</td>
                      <td className="py-3 pr-3"><Link href={`/admin/giveaway?u=${r.userId}`} className="font-medium text-white hover:text-accent-text">{r.name}</Link><div className="text-[12px] text-muted">{r.email} · {r.phone}</div></td>
                      <td className="py-3 pr-3 text-soft">{r.invited}</td>
                      <td className="py-3 pr-3"><span className={ok ? 'font-bold text-success' : 'font-semibold text-white'}>{r.qualified}</span><span className="text-muted"> / {c.minReferrals}</span></td>
                      <td className="py-3 pr-3 text-soft">{naira(r.deposits)}</td>
                      <td className="py-3 pr-3">{ok && prizeIdx >= 0 && prizeIdx < 3 ? <span className="badge bg-accent/15 text-accent-text">{c.prizes[prizeIdx]}</span> : <span className="text-[12px] text-muted">{ok ? 'Qualified' : 'Not yet'}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-muted">No referrals yet. Share the giveaway and this fills up as people sign up with referral links.</p>
        )}
      </section>

      {/* ── Settings ── */}
      <section aria-labelledby="gset" className="card max-w-3xl p-6">
        <h2 id="gset" className="mb-4 text-lg font-semibold text-white">Giveaway settings</h2>
        <ActionForm action={saveGiveawaySettings} submit="Save giveaway" className="space-y-4">
          <div>
            <label htmlFor="g-title" className="label">Name</label>
            <input id="g-title" name="title" defaultValue={c.title} maxLength={80} className="input" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="g-start" className="label">Starts</label><input id="g-start" name="start" type="date" defaultValue={day(c.start)} className="input" /></div>
            <div><label htmlFor="g-end" className="label">Ends (end of day)</label><input id="g-end" name="end" type="date" defaultValue={day(c.end)} className="input" /></div>
            <div><label htmlFor="g-min" className="label">Counted referrals needed</label><input id="g-min" name="minReferrals" type="number" min={1} defaultValue={c.minReferrals} className="input" /></div>
            <div><label htmlFor="g-dep" className="label">Minimum deposit per referral (₦)</label><input id="g-dep" name="minDeposit" type="number" min={0} defaultValue={c.minDeposit} className="input" /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {c.prizes.map((p, i) => (
              <div key={i}><label htmlFor={`g-p${i}`} className="label">{['1st', '2nd', '3rd'][i]} prize</label><input id={`g-p${i}`} name={`prize${i}`} defaultValue={p} maxLength={60} className="input" /></div>
            ))}
          </div>
          <label className="flex items-center gap-2.5 text-soft"><input type="checkbox" name="enabled" defaultChecked={c.enabled} className="h-4 w-4" /> Show the giveaway on the website</label>
        </ActionForm>
      </section>
    </>
  );
}
