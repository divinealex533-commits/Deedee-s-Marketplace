import type { CSSProperties } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight, BadgeCheck, CheckCircle2, ChevronDown, Clock, Crown, Download, Gift, Globe, Hourglass, ShieldCheck, Smartphone,
  Sparkles, Target, Trophy, UserPlus, Users, Wallet, XCircle,
} from 'lucide-react';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { naira, timeAgo } from '@/lib/format';
import { SITE_URL, telegramChannelLink } from '@/lib/site';
import { getReferralConfig } from '@/lib/settings';
import GiveawayCountdown from '@/components/GiveawayCountdown';
import GiveawayShare from '@/components/GiveawayShare';
import GiveawayCalculator from '@/components/GiveawayCalculator';
import {
  getGiveawayConfig, giveawayPhase, giveawayTotals, longDate, myGiveawayStats, myReferredFriends, publicLeaderboard,
} from '@/lib/giveaway';

export const metadata = {
  title: 'Referral Giveaway: win an iPhone 15',
  description: 'Refer friends to DeeDee’s Marketplace. Top 3 referrers win an iPhone 15, a website, and a mystery prize.',
  openGraph: { images: ['/giveaway/deedees-giveaway-post.png'] },
};

const PLACE = ['1st', '2nd', '3rd'];
const MILESTONES = [0.125, 0.25, 0.5, 0.75, 1];

/** Simple shapes for the three prizes (no brand artwork). */
function PrizeArt({ i, big = false }: { i: number; big?: boolean }) {
  if (i === 0)
    return (
      <div className={`dd-bob rounded-[22px] bg-gradient-to-br from-[#F5D0FE] to-[#C4B5FD] p-1.5 shadow-2xl shadow-black/40 ${big ? 'h-44 w-24' : 'h-28 w-16'}`} style={{ '--r': '-8deg' } as CSSProperties}>
        <div className="relative grid h-full w-full grid-cols-2 content-start gap-1.5 rounded-[17px] bg-gradient-to-b from-[#1E1B4B] to-[#4C1D95] px-2 pt-6">
          <span className="absolute left-1/2 top-1.5 h-2 w-1/3 -translate-x-1/2 rounded-full bg-black" />
          {['#F472B6', '#60A5FA', '#34D399', '#FCD34D', '#A78BFA', '#FB923C'].slice(0, big ? 6 : 4).map((c) => (
            <span key={c} className="h-5 rounded-md" style={{ background: c }} />
          ))}
        </div>
      </div>
    );
  if (i === 1)
    return (
      <div className={`dd-bob overflow-hidden rounded-2xl bg-white shadow-2xl shadow-black/40 [animation-delay:-1.5s] ${big ? 'w-40' : 'w-28'}`} style={{ '--r': '5deg' } as CSSProperties}>
        <div className="flex h-5 items-center gap-1 bg-[#EDE9FE] px-2">{[0, 1, 2].map((k) => <span key={k} className="h-2 w-2 rounded-full bg-[#A78BFA]" />)}</div>
        <div className="space-y-1.5 p-2.5">
          <div className="h-3 w-4/5 rounded bg-accent" />
          <div className="h-2 w-3/5 rounded bg-[#C4B5FD]" />
          <div className="grid grid-cols-3 gap-1">{[0, 1, 2].map((k) => <div key={k} className={`${big ? 'h-8' : 'h-6'} rounded bg-[#EDE9FE]`} />)}</div>
        </div>
      </div>
    );
  return (
    <div className="dd-bob relative [animation-delay:-3s]" style={{ '--r': '0deg' } as CSSProperties}>
      <span aria-hidden="true" className={`emoji block leading-none ${big ? 'text-[110px]' : 'text-[72px]'}`}>🎁</span>
      <span aria-hidden="true" className={`absolute -right-3 -top-4 font-display font-bold text-[#FCD34D] ${big ? 'text-5xl' : 'text-4xl'}`}>?</span>
    </div>
  );
}

const STATUS = {
  counted: { label: 'Counts', cls: 'bg-[#0F3B2C] text-success', icon: CheckCircle2 },
  partial: { label: 'Deposited, not enough yet', cls: 'bg-[#3D2E0A] text-warn', icon: Hourglass },
  waiting: { label: 'No deposit yet', cls: 'bg-line text-soft', icon: Clock },
  removed: { label: 'Not counted', cls: 'bg-[#3A1520] text-danger', icon: XCircle },
} as const;

export default async function GiveawayPage() {
  const c = await getGiveawayConfig();
  if (!c.enabled) notFound();
  const phase = giveawayPhase(c);
  const [board, totals, referral, session] = await Promise.all([publicLeaderboard(), giveawayTotals(), getReferralConfig(), getSession()]);
  const me = session ? await prisma.user.findUnique({ where: { id: session.uid }, select: { id: true, name: true, referralCode: true, role: true } }) : null;
  const isCustomer = Boolean(me && me.role !== 'ADMIN');
  const [mine, friends] = isCustomer && me ? await Promise.all([myGiveawayStats(c, me.id), myReferredFriends(c, me.id)]) : [null, []];
  const link = me ? `${SITE_URL}/signup?ref=${me.referralCode}` : null;
  const min = naira(c.minDeposit * 100);
  const daysLeft = Math.max(0, Math.ceil((new Date(c.end).getTime() - Date.now()) / 86400000));
  const pct = mine ? Math.min(100, (mine.qualified / c.minReferrals) * 100) : 0;
  // Once qualified: how many more to pass the current 3rd place
  const toTop3 = mine && mine.qualified >= c.minReferrals && !(mine.rank && mine.rank <= 3) ? Math.max(0, totals.thirdPlace + 1 - mine.qualified) : 0;
  const podium = [1, 0, 2]; // 2nd, 1st, 3rd

  // Progress ring geometry
  const R = 62;
  const CIRC = 2 * Math.PI * R;

  return (
    <>
      {/* ───────── HERO ───────── */}
      <section className="theme-fixed relative overflow-hidden bg-gradient-to-br from-accent via-[#4A2FD6] to-[#1E1466] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-[#F59E0B]/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 18 }, (_, k) => (
            <span
              key={k}
              className="dd-confetti absolute top-0 block rounded-sm"
              style={{
                left: `${(k * 53) % 100}%`,
                width: k % 3 ? 8 : 10,
                height: k % 3 ? 16 : 10,
                background: ['#FCD34D', '#F472B6', '#60A5FA', '#34D399', '#FFFFFF', '#A78BFA'][k % 6],
                animationDuration: `${7 + (k % 5)}s`,
                animationDelay: `${-(k * 0.9)}s`,
                borderRadius: k % 3 ? 3 : 999,
              }}
            />
          ))}
        </div>

        <div className="container-x relative py-12 sm:py-16">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold">
              <span className="relative flex h-2 w-2"><span className={`absolute inline-flex h-full w-full rounded-full ${phase === 'live' ? 'animate-pulse-dot bg-[#86EFAC]' : 'bg-white/60'}`} /><span className={`relative inline-flex h-2 w-2 rounded-full ${phase === 'live' ? 'bg-[#86EFAC]' : 'bg-white/60'}`} /></span>
              {phase === 'ended' ? 'Giveaway ended' : phase === 'upcoming' ? 'Starting soon' : 'Live now'}
            </span>
            <span className="rounded-full bg-[#FCD34D] px-3.5 py-1.5 text-sm font-bold text-[#3A2A00]">{c.title}</span>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-10">
            <div className="min-w-0 flex-[1_1_440px]">
              <h1 className="font-display text-[clamp(40px,6.4vw,72px)] font-bold leading-[1.02]">Refer friends.<br />Win an <span className="text-[#FCD34D]">{c.prizes[0]}</span>.</h1>
              <p className="mt-4 max-w-xl text-lg text-white/85">The top 3 referrers win. Every friend who joins with your link and deposits {min}+ counts. Reach {c.minReferrals} to qualify.</p>
              <div className="mt-7">
                {phase !== 'ended' ? (
                  <GiveawayCountdown until={phase === 'upcoming' ? c.start : c.end} label={phase === 'upcoming' ? 'Starts in' : 'Ends in'} />
                ) : (
                  <p className="font-semibold">Winners are being checked. Follow our Telegram for the announcement.</p>
                )}
              </div>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link href={isCustomer ? '#my-progress' : '/signup'} className="btn bg-white px-7 py-4 text-base font-semibold text-[#2E1FA0] hover:bg-white/90">
                  {isCustomer ? 'See my progress' : me ? 'Open my dashboard' : 'Join free & get your link'} <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                </Link>
                <a href={telegramChannelLink} target="_blank" rel="noopener noreferrer" className="btn border border-white/40 bg-white/10 px-7 py-4 text-base font-semibold text-white hover:bg-white/20">Follow updates on Telegram</a>
              </div>
            </div>

            {/* Podium */}
            <div className="mx-auto grid w-full max-w-[440px] flex-[1_1_340px] grid-cols-3 items-end gap-2" aria-label="Prizes">
              {podium.map((i) => (
                <div key={i} className="flex flex-col items-center">
                  <div className="mb-3 flex h-48 items-end justify-center"><PrizeArt i={i} big={i === 0} /></div>
                  <div className={`w-full rounded-t-2xl border-x border-t text-center ${i === 0 ? 'dd-glow h-36 border-[#FCD34D] bg-[#FCD34D]/25' : i === 1 ? 'h-28 border-white/30 bg-white/15' : 'h-24 border-white/25 bg-white/10'}`}>
                    <div className={`mx-auto -mt-5 flex h-10 w-10 items-center justify-center rounded-full font-display text-lg font-bold ${i === 0 ? 'bg-[#FCD34D] text-[#3A2A00]' : i === 1 ? 'bg-[#E5E7EB] text-[#1F2937]' : 'bg-[#F59E0B] text-[#3A1A00]'}`}>{i + 1}</div>
                    <div className="mt-2 px-1 text-[11px] font-bold uppercase tracking-wide text-white/70">{PLACE[i]} prize</div>
                    <div className="px-1 font-display text-[15px] font-bold leading-tight sm:text-base">{c.prizes[i]}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ───────── LIVE STATS ───────── */}
      <section aria-label="Giveaway stats" className="container-x relative -mt-6">
        <ul className="grid grid-cols-2 gap-3 rounded-3xl border border-line2 bg-panel p-4 shadow-2xl shadow-black/30 lg:grid-cols-4">
          {[
            { icon: Users, value: totals.referrers.toLocaleString(), label: 'People competing' },
            { icon: BadgeCheck, value: totals.counted.toLocaleString(), label: 'Referrals counted' },
            { icon: Crown, value: totals.topCount.toLocaleString(), label: 'Top score so far' },
            { icon: Hourglass, value: phase === 'ended' ? 'Ended' : daysLeft.toLocaleString(), label: phase === 'ended' ? 'Giveaway' : 'Days left' },
          ].map(({ icon: Icon, value, label }) => (
            <li key={label} className="flex items-center gap-3 rounded-2xl bg-panel2 p-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/15"><Icon className="h-5 w-5 text-accent-text" aria-hidden="true" /></span>
              <span className="min-w-0"><span className="block font-display text-2xl font-bold leading-none text-white">{value}</span><span className="text-[13px] text-muted">{label}</span></span>
            </li>
          ))}
        </ul>
        {totals.referrers === 0 && phase === 'live' && <p className="mt-3 text-center text-sm text-muted">It just started. Be the first on the board! 🚀</p>}
      </section>

      {/* ───────── MY PROGRESS ───────── */}
      {isCustomer && mine && link && (
        <section id="my-progress" className="container-x scroll-mt-24 pt-12">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-8 p-6 sm:p-8">
              {/* Ring */}
              <div className="relative mx-auto h-40 w-40 shrink-0" role="img" aria-label={`${mine.qualified} of ${c.minReferrals} counted referrals`}>
                <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle cx="80" cy="80" r={R} fill="none" strokeWidth="14" className="stroke-line" />
                  <circle cx="80" cy="80" r={R} fill="none" strokeWidth="14" strokeLinecap="round" stroke="url(#gw)" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct / 100)} />
                  <defs><linearGradient id="gw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7C5CFF" /><stop offset="1" stopColor="#34D399" /></linearGradient></defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-4xl font-bold text-white">{mine.qualified}</span>
                  <span className="text-[13px] text-muted">of {c.minReferrals}</span>
                </div>
              </div>

              <div className="min-w-0 flex-[1_1_300px]">
                <p className="text-sm font-semibold text-accent-text">Your progress, {me!.name.split(' ')[0]}</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  {mine.qualified >= c.minReferrals ? (mine.rank && mine.rank <= 3 ? `You’re #${mine.rank}: in the winning spots! 🏆` : 'You qualify! Now climb into the top 3.') : `${c.minReferrals - mine.qualified} more to qualify`}
                </h2>
                <p className="mt-1 text-muted">
                  {mine.invited} joined with your link · {mine.qualified} counted{mine.rank ? ` · rank #${mine.rank}` : ''}
                  {toTop3 > 0 ? ` · ${toTop3} more to reach the top 3` : ''}
                </p>
                {/* Milestones */}
                <ol className="mt-5 grid grid-cols-5 gap-1.5" aria-label="Milestones">
                  {MILESTONES.map((m) => {
                    const at = Math.round(c.minReferrals * m);
                    const done = mine.qualified >= at;
                    return (
                      <li key={m} className="text-center">
                        <div className={`h-2 rounded-full ${done ? 'bg-gradient-to-r from-accent to-success' : 'bg-line'}`} />
                        <div className={`mt-1.5 text-[12px] font-semibold ${done ? 'text-success' : 'text-muted'}`}>{done ? '✓ ' : ''}{at}</div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>

            <div className="border-t border-line bg-panel2/50 p-6 sm:p-8">
              <h3 className="mb-3 font-semibold text-white">Share your link</h3>
              <GiveawayShare link={link} prize={c.prizes[0]} />
            </div>

            <div className="border-t border-line p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-white">Your referrals</h3>
                <span className="text-sm text-muted">{friends.filter((f) => f.status === 'counted').length} counted · {friends.filter((f) => f.status !== 'counted').length} waiting</span>
              </div>
              {friends.length ? (
                <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
                  {friends.map((f) => {
                    const s = STATUS[f.status];
                    return (
                      <li key={f.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel2 px-3 py-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent-text">{f.name.slice(0, 1).toUpperCase()}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate font-medium text-white">{f.name}</span><span className="text-[12px] text-muted">Joined {timeAgo(f.joined)}</span></span>
                        <span className={`badge shrink-0 ${s.cls}`}><s.icon className="h-3.5 w-3.5" aria-hidden="true" /> {s.label}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 rounded-xl border border-dashed border-line2 p-5 text-center text-muted">No one yet. Share your link above. Each friend who deposits {min}+ moves you up.</p>
              )}
              {friends.some((f) => f.status !== 'counted' && f.status !== 'removed') && (
                <p className="mt-3 text-sm text-warn">Friends waiting? Remind them to fund their wallet with at least {min} so they count for you.</p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ───────── HOW TO WIN ───────── */}
      <section className="container-x pt-16">
        <p className="eyebrow mb-3">How to win</p>
        <h2 className="h-section">Four simple steps</h2>
        <ol className="relative mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: UserPlus, title: 'Create your free account', text: 'Your personal referral link is waiting in your dashboard.' },
            { icon: Sparkles, title: 'Share your link', text: 'Status, groups, TikTok, Telegram: the more people see it, the better.' },
            { icon: Wallet, title: `Friends deposit ${min}+`, text: `Each friend who joins with your link and deposits ${min} or more counts.` },
            { icon: Target, title: `Hit ${c.minReferrals}, then climb`, text: `Reach ${c.minReferrals} counted referrals. The top 3 by count win.` },
          ].map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="glow-card card relative overflow-hidden p-6">
              <span aria-hidden="true" className="pointer-events-none absolute -right-3 -top-6 font-display text-[110px] font-bold leading-none text-accent/10">{i + 1}</span>
              <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/40"><Icon className="h-6 w-6" aria-hidden="true" /></span>
              <h3 className="relative mt-4 text-lg font-semibold text-white">{title}</h3>
              <p className="relative mt-1.5 text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ───────── PRIZES ───────── */}
      <section className="container-x pt-16">
        <p className="eyebrow mb-3">The prizes</p>
        <h2 className="h-section">What you can win</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {c.prizes.map((p, i) => {
            const Icon = [Smartphone, Globe, Gift][i]!;
            return (
              <div key={i} className={`card relative overflow-hidden p-6 ${i === 0 ? 'border-[#FCD34D]/60' : ''}`}>
                <div aria-hidden="true" className={`pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full blur-3xl ${i === 0 ? 'bg-[#FCD34D]/25' : 'bg-accent/20'}`} />
                <div className="relative flex items-center justify-between">
                  <span className={`rounded-full px-3 py-1 text-[12px] font-bold uppercase ${i === 0 ? 'bg-[#FCD34D] text-[#3A2A00]' : 'bg-accent/15 text-accent-text'}`}>{PLACE[i]} place</span>
                  <Icon className="h-6 w-6 text-accent-text" aria-hidden="true" />
                </div>
                <div className="relative my-6 flex h-40 items-center justify-center"><PrizeArt i={i} big /></div>
                <h3 className="relative font-display text-2xl font-bold text-white">{p}</h3>
                <p className="relative mt-1 text-[15px] text-muted">
                  {i === 0 ? 'Brand new, for the referrer with the most counted referrals.' : i === 1 ? 'A professional website for your business or brand, built by our team.' : 'A surprise prize, revealed when the winners are announced.'}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ───────── LEADERBOARD ───────── */}
      <section className="container-x pt-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow mb-3">Live leaderboard</p>
            <h2 className="h-section">Top referrers</h2>
          </div>
          <p className="text-sm text-muted">Updates every minute · counted referrals only</p>
        </div>
        {board.length ? (
          <ol className="mt-6 space-y-2">
            {board.map((r, i) => {
              const you = me?.id === r.id;
              const w = Math.min(100, (r.qualified / Math.max(c.minReferrals, board[0]!.qualified)) * 100);
              return (
                <li key={r.id} className={`rounded-2xl border p-4 ${you ? 'border-success bg-[#0F3B2C]/40' : i < 3 ? 'border-accent/50 bg-accent/10' : 'border-line bg-panel'}`}>
                  <div className="flex items-center gap-4">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display font-bold ${i === 0 ? 'bg-[#FCD34D] text-[#3A2A00]' : i === 1 ? 'bg-[#E5E7EB] text-[#1F2937]' : i === 2 ? 'bg-[#F59E0B] text-[#3A1A00]' : 'bg-panel2 text-soft'}`}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-white">{r.name}{you ? ' (you)' : ''}</span>
                    <span className="text-right">
                      <span className="block font-display text-lg font-bold text-white">{r.qualified}<span className="text-sm text-muted"> / {c.minReferrals}</span></span>
                      {i < 3 && <span className={`block text-[12px] font-semibold ${r.qualified >= c.minReferrals ? 'text-success' : 'text-muted'}`}>{r.qualified >= c.minReferrals ? `On track: ${c.prizes[i]}` : 'Not qualified yet'}</span>}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-full bg-gradient-to-r from-accent to-success" style={{ width: `${w}%` }} /></div>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="card mt-6 flex flex-col items-center p-10 text-center">
            <Trophy className="h-10 w-10 text-accent-text" aria-hidden="true" />
            <p className="mt-3 font-semibold text-white">The board is empty: first place is wide open</p>
            <p className="mt-1 text-muted">Share your link today and claim the top spot.</p>
          </div>
        )}
      </section>

      {/* ───────── CALCULATOR ───────── */}
      <section className="container-x pt-16">
        <GiveawayCalculator target={c.minReferrals} minDeposit={c.minDeposit} percent={referral.percent} maxBonus={referral.maxBonus} bonusOn={referral.enabled} />
      </section>

      {/* ───────── SHARE KIT ───────── */}
      <section className="container-x pt-16">
        <p className="eyebrow mb-3">Share kit</p>
        <h2 className="h-section">Posters to share</h2>
        <p className="mt-2 text-muted">Download, post on your status, TikTok or groups, and add your referral link in the caption.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {[
            { src: '/giveaway/deedees-giveaway-post.png', label: 'Square post', note: 'WhatsApp, Telegram, Instagram', w: 1080, h: 1350 },
            { src: '/giveaway/deedees-giveaway-story.png', label: 'Story / TikTok', note: 'Status, TikTok, Reels', w: 1080, h: 1920 },
          ].map((p) => (
            <figure key={p.src} className="card overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={`DeeDee’s referral giveaway poster (${p.label.toLowerCase()})`} width={p.w} height={p.h} loading="lazy" className="max-h-[420px] w-full bg-panel2 object-contain" />
              <figcaption className="flex items-center justify-between gap-3 p-4">
                <span><span className="block font-semibold text-white">{p.label}</span><span className="text-[13px] text-muted">{p.note}</span></span>
                <a href={p.src} download className="btn btn-primary btn-sm"><Download className="h-4 w-4" aria-hidden="true" /> Download</a>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ───────── FAQ ───────── */}
      <section className="container-x pt-16">
        <div className="mx-auto max-w-3xl">
          <p className="eyebrow mb-3 text-center">Questions</p>
          <h2 className="h-section text-center">Giveaway FAQ</h2>
          <div className="mt-8 space-y-3">
            {[
              ['When does a referral count?', `When your friend signs up with your link during the giveaway, and their approved wallet deposits during the giveaway add up to at least ${min}. It can be one deposit or several.`],
              ['Do pending deposits count?', 'No. A deposit counts once our team approves it. Most are approved within minutes.'],
              ['Where do I find my link?', 'In your dashboard and on this page once you’re logged in. It looks like deedeesmarketplace.org/signup?ref=YOURCODE.'],
              ['What if two people have the same count?', 'The person whose referrals deposited more in total ranks higher.'],
              ['Can I refer myself or make fake accounts?', 'No. Every referral is checked, including bank names on deposits. Fake or self-referred accounts are removed, and the referrer can be disqualified.'],
              ['Do I still get my normal referral bonus?', referral.enabled ? `Yes. You still get ${referral.percent}% of each friend’s first deposit (up to ${naira(referral.maxBonus * 100)}) in your wallet, on top of the giveaway.` : 'The normal referral bonus is paused right now, but every friend still counts for the giveaway.'],
              ['How will winners be announced?', `After ${longDate(c.end)}, we check the results and announce the winners on our Telegram channel, then call them on the phone number on their account.`],
            ].map(([q, a]) => (
              <details key={q} className="card group [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-[17px] font-semibold text-white">
                  {q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="px-6 pb-5 text-[15px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── RULES ───────── */}
      <section className="container-x py-16">
        <div className="card p-6 sm:p-8">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-white"><ShieldCheck className="h-6 w-6 text-accent-text" aria-hidden="true" /> Official rules</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] text-soft marker:text-accent-text">
            <li>Runs from {longDate(c.start)} to {longDate(c.end)} (Lagos time).</li>
            <li>A referral counts when your friend signs up with your link during the giveaway and their approved deposits during the giveaway add up to at least {min}.</li>
            <li>You need at least {c.minReferrals} counted referrals to qualify. The 3 qualified referrers with the most counted referrals win: 1st {c.prizes[0]}, 2nd {c.prizes[1]}, 3rd {c.prizes[2]}. Ties go to the higher total deposited by referrals.</li>
            <li>Every referral is checked. Fake accounts, self-referrals (signing up yourself or paying for your own referrals), and duplicate or banned accounts are removed and can disqualify the referrer.</li>
            <li>Winners are announced on our Telegram channel and contacted through the phone number on their account. Prizes can’t be exchanged for cash.</li>
            <li>DeeDee’s Marketplace may change or end the giveaway if required, and will announce any change here.</li>
          </ul>
          {!me && (
            <Link href="/signup" className="btn btn-primary mt-6">Join free & get your link <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          )}
        </div>
      </section>
    </>
  );
}
