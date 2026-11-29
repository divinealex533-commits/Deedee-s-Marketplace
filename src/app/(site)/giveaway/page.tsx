import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Download, Gift, Globe, Share2, Smartphone, Trophy, UserPlus, Wallet } from 'lucide-react';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { naira } from '@/lib/format';
import { SITE_URL, telegramChannelLink } from '@/lib/site';
import CopyButton from '@/components/CopyButton';
import GiveawayCountdown from '@/components/GiveawayCountdown';
import { longDate, getGiveawayConfig, giveawayPhase, myGiveawayStats, publicLeaderboard } from '@/lib/giveaway';

export const revalidate = 60;
export const metadata = {
  title: 'Referral Giveaway: win an iPhone 15',
  description: 'Refer friends to DeeDee’s Marketplace. Top 3 referrers win an iPhone 15, a website, and a mystery prize.',
};

const PRIZE_ICONS = [Smartphone, Globe, Gift];
const PLACE = ['1st prize', '2nd prize', '3rd prize'];

export default async function GiveawayPage() {
  const c = await getGiveawayConfig();
  if (!c.enabled) notFound();
  const phase = giveawayPhase(c);
  const [board, session] = await Promise.all([publicLeaderboard(), getSession()]);
  const me = session ? await prisma.user.findUnique({ where: { id: session.uid }, select: { id: true, referralCode: true, role: true } }) : null;
  const mine = me && me.role !== 'ADMIN' ? await myGiveawayStats(c, me.id) : null;
  const link = me ? `${SITE_URL}/signup?ref=${me.referralCode}` : null;
  const min = naira(c.minDeposit * 100);

  return (
    <>
      {/* ── Hero ── */}
      <section className="theme-fixed relative overflow-hidden bg-gradient-to-br from-accent via-[#4A2FD6] to-[#1E1466] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-[#F59E0B]/25 blur-3xl" />
        <div className="container-x relative flex flex-wrap items-center gap-10 py-14 sm:py-20">
          <div className="min-w-0 flex-[1_1_440px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold"><Trophy className="h-4 w-4" aria-hidden="true" /> {phase === 'ended' ? 'Giveaway ended' : phase === 'upcoming' ? 'Starting soon' : 'Live now'}</span>
            <h1 className="mt-5 font-display text-[clamp(38px,6vw,68px)] font-bold leading-[1.02]">Refer friends.<br />Win an <span className="text-[#FCD34D]">{c.prizes[0]}</span>.</h1>
            <p className="mt-4 max-w-xl text-lg text-white/85">
              The top 3 referrers win. Each friend who joins with your link and deposits at least {min} counts. Reach {c.minReferrals} to qualify.
            </p>
            <div className="mt-7">
              {phase !== 'ended' ? <GiveawayCountdown until={phase === 'upcoming' ? c.start : c.end} label={phase === 'upcoming' ? 'Starts in' : 'Ends in'} /> : <p className="font-semibold">Winners are being checked. Follow our Telegram for the announcement.</p>}
            </div>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href={me ? '#my-progress' : '/signup'} className="btn bg-white px-7 py-4 text-base font-semibold text-[#2E1FA0] hover:bg-white/90">
                {me ? 'See my progress' : 'Join free & get your link'} <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
              </Link>
              <a href={telegramChannelLink} target="_blank" rel="noopener noreferrer" className="btn border border-white/40 bg-white/10 px-7 py-4 text-base font-semibold text-white hover:bg-white/20">Follow updates on Telegram</a>
            </div>
          </div>
          <ul className="grid min-w-0 flex-[1_1_320px] gap-3">
            {c.prizes.map((p, i) => {
              const Icon = PRIZE_ICONS[i]!;
              return (
                <li key={i} className={`flex items-center gap-4 rounded-3xl border p-5 backdrop-blur ${i === 0 ? 'border-[#FCD34D]/60 bg-white/15' : 'border-white/20 bg-white/10'}`}>
                  <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${i === 0 ? 'bg-[#FCD34D] text-[#3A2A00]' : 'bg-white/20'}`}><Icon className="h-7 w-7" aria-hidden="true" /></span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold uppercase tracking-wide text-white/70">{PLACE[i]}</span>
                    <span className="block font-display text-2xl font-bold">{p}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ── My progress ── */}
      {mine && link && (
        <section id="my-progress" className="container-x scroll-mt-24 pt-12">
          <div className="card p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Your progress</h2>
                <p className="mt-1 text-muted">{mine.invited} joined with your link · {mine.qualified} counted{mine.rank ? ` · you’re #${mine.rank}` : ''}</p>
              </div>
              <div className="font-display text-4xl font-bold text-white">{mine.qualified}<span className="text-xl text-muted"> / {c.minReferrals}</span></div>
            </div>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`${mine.qualified} of ${c.minReferrals} counted referrals`}>
              <div className="h-full rounded-full bg-gradient-to-r from-accent to-success" style={{ width: `${Math.min(100, (mine.qualified / c.minReferrals) * 100)}%` }} />
            </div>
            {mine.invited > mine.qualified && (
              <p className="mt-3 text-sm text-warn">{mine.invited - mine.qualified} friend{mine.invited - mine.qualified === 1 ? ' has' : 's have'} joined but not deposited {min} yet. Remind them!</p>
            )}
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5">
              <code className="min-w-0 flex-1 truncate text-sm text-soft">{link}</code>
              <CopyButton value={link} label="Your referral link" />
            </div>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Join me on DeeDee’s Marketplace, the easiest place to buy social media accounts: ${link}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn mt-3 w-full bg-whatsapp text-white hover:brightness-110 sm:w-auto"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" /> Share on WhatsApp
            </a>
          </div>
        </section>
      )}

      {/* ── How to win ── */}
      <section className="container-x pt-16">
        <p className="eyebrow mb-3">How to win</p>
        <h2 className="h-section">Four steps</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: UserPlus, title: 'Create your free account', text: 'Your personal referral link is in your dashboard.' },
            { icon: Share2, title: 'Share your link', text: 'Send it to friends, groups, your status and socials.' },
            { icon: Wallet, title: `Friends deposit ${min}+`, text: `Each friend who joins with your link and deposits ${min} or more counts.` },
            { icon: Trophy, title: `Reach ${c.minReferrals} and climb`, text: `Hit ${c.minReferrals} counted referrals. The top 3 by count win.` },
          ].map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="card p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent font-display font-bold text-white">{i + 1}</span>
                <Icon className="h-6 w-6 text-accent-text" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
              <p className="mt-1.5 text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Leaderboard ── */}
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
            {board.map((r, i) => (
              <li key={r.id} className={`flex items-center gap-4 rounded-2xl border p-4 ${i < 3 ? 'border-accent/50 bg-accent/10' : 'border-line bg-panel'}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display font-bold ${i < 3 ? 'bg-accent text-white' : 'bg-panel2 text-soft'}`}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold text-white">{r.name}</span>
                <span className="text-right">
                  <span className="block font-display text-lg font-bold text-white">{r.qualified}<span className="text-sm text-muted"> / {c.minReferrals}</span></span>
                  {i < 3 && r.qualified >= c.minReferrals && <span className="block text-[12px] font-semibold text-success">{c.prizes[i]}</span>}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="card mt-6 p-8 text-center text-muted">No one on the board yet. Share your link and be the first!</p>
        )}
      </section>

      {/* ── Share kit ── */}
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

      {/* ── Rules ── */}
      <section className="container-x py-16">
        <div className="card p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-white">Rules</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] text-soft marker:text-accent-text">
            <li>Runs from {longDate(c.start)} to {longDate(c.end)} (Lagos time).</li>
            <li>A referral counts when your friend signs up with your link during the giveaway and their approved deposits during the giveaway add up to at least {min}.</li>
            <li>You need at least {c.minReferrals} counted referrals to qualify. The 3 qualified referrers with the most counted referrals win: 1st {c.prizes[0]}, 2nd {c.prizes[1]}, 3rd {c.prizes[2]}. Ties go to the higher total deposited by referrals.</li>
            <li>Every referral is checked. Fake accounts, self-referrals (signing up yourself or paying for your own referrals), and duplicate or banned accounts are removed and can disqualify the referrer.</li>
            <li>Winners are announced on our Telegram channel and contacted through the phone number on their account. Prizes can’t be exchanged for cash.</li>
            <li>DeeDee’s Marketplace may change or end the giveaway if required, and will announce any change here.</li>
          </ul>
        </div>
      </section>
    </>
  );
}
