import { unstable_cache } from 'next/cache';
import { prisma } from './db';
import { reviewerName } from './reviews';

/**
 * Referral giveaway.
 * A referral COUNTS (is "qualified") when the friend signed up with the referrer's link during the giveaway
 * and their approved deposits during the giveaway add up to at least `minDeposit` naira.
 * Referrers with at least `minReferrals` qualified referrals are eligible; the top 3 win, in order.
 */
export type GiveawayConfig = {
  enabled: boolean;
  title: string;
  start: string; // ISO
  end: string; // ISO
  minReferrals: number;
  minDeposit: number; // naira
  prizes: [string, string, string];
  /** Referred accounts the admin disqualified (e.g. fake or self-referred) */
  excluded: string[];
};

export const GIVEAWAY_DEFAULTS: GiveawayConfig = {
  enabled: true,
  title: 'DeeDee’s Mega Referral Giveaway',
  start: '2026-11-29T00:00:00+01:00',
  end: '2027-03-31T23:59:59+01:00',
  minReferrals: 200,
  minDeposit: 10000,
  prizes: ['iPhone 15', 'A website built for you', 'Mystery prize'],
  excluded: [],
};

export const getGiveawayConfig = unstable_cache(
  async (): Promise<GiveawayConfig> => {
    try {
      const row = await prisma.setting.findUnique({ where: { key: 'giveaway' } });
      return row ? { ...GIVEAWAY_DEFAULTS, ...JSON.parse(row.value) } : GIVEAWAY_DEFAULTS;
    } catch {
      return GIVEAWAY_DEFAULTS;
    }
  },
  ['giveaway-config'],
  { tags: ['settings', 'giveaway'], revalidate: 300 },
);

export async function saveGiveawayConfig(c: GiveawayConfig) {
  const value = JSON.stringify(c);
  await prisma.setting.upsert({ where: { key: 'giveaway' }, create: { key: 'giveaway', value }, update: { value } });
}

/** "31 March 2027" in Lagos time */
export function longDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
}

export type GiveawayPhase = 'upcoming' | 'live' | 'ended';
export function giveawayPhase(c: GiveawayConfig, now = new Date()): GiveawayPhase {
  if (now < new Date(c.start)) return 'upcoming';
  if (now > new Date(c.end)) return 'ended';
  return 'live';
}

export type LeaderRow = {
  userId: string;
  name: string;
  email: string;
  phone: string;
  referralCode: string;
  invited: number;
  qualified: number;
  /** Deposits by this person's qualified referrals, kobo */
  qualifiedDeposits: number;
  /** All deposits by their referrals in the giveaway, kobo */
  deposits: number;
};

/** Ranked referrers: most qualified referrals first, then most deposited. */
export async function giveawayLeaderboard(c: GiveawayConfig, limit = 50, onlyUserId?: string): Promise<LeaderRow[]> {
  const start = new Date(c.start);
  const end = new Date(c.end);
  const min = Math.round(c.minDeposit * 100);
  const excluded = c.excluded.length ? c.excluded : ['-'];
  const rows = await prisma.$queryRaw<
    { userId: string; name: string; email: string; phone: string; referralCode: string; invited: number; qualified: number; qualifiedDeposits: bigint; deposits: bigint }[]
  >`
    WITH dep AS (
      SELECT d."userId", SUM(COALESCE(d."approvedAmount", d.amount))::bigint AS total
      FROM "Deposit" d
      WHERE d.status = 'APPROVED' AND d."createdAt" >= ${start} AND d."createdAt" <= ${end}
      GROUP BY d."userId"
    ), refd AS (
      SELECT u."referredById" AS ref, COALESCE(dep.total, 0) AS total
      FROM "User" u
      LEFT JOIN dep ON dep."userId" = u.id
      WHERE u."referredById" IS NOT NULL
        AND u."createdAt" >= ${start} AND u."createdAt" <= ${end}
        AND u.banned = false
        AND u.id <> ALL(${excluded}::text[])
    )
    SELECT p.id AS "userId", p.name, p.email, p.phone, p."referralCode",
      COUNT(*)::int AS invited,
      (COUNT(*) FILTER (WHERE r.total >= ${min}))::int AS qualified,
      COALESCE(SUM(r.total) FILTER (WHERE r.total >= ${min}), 0)::bigint AS "qualifiedDeposits",
      COALESCE(SUM(r.total), 0)::bigint AS deposits
    FROM refd r
    JOIN "User" p ON p.id = r.ref AND p.banned = false AND p.role <> 'ADMIN'
    WHERE (${onlyUserId ?? null}::text IS NULL OR p.id = ${onlyUserId ?? null}::text)
    GROUP BY p.id
    ORDER BY qualified DESC, "qualifiedDeposits" DESC, invited DESC, p."createdAt" ASC
    LIMIT ${limit}
  `;
  return rows.map((r) => ({ ...r, qualifiedDeposits: Number(r.qualifiedDeposits), deposits: Number(r.deposits) }));
}

/** Public leaderboard: first name + last initial only. Cached for a minute. */
export const publicLeaderboard = unstable_cache(
  async () => {
    const c = await getGiveawayConfig();
    try {
      const rows = await giveawayLeaderboard(c, 10);
      return rows.filter((r) => r.invited > 0).map((r) => ({ id: r.userId, name: reviewerName(r.name), qualified: r.qualified, invited: r.invited }));
    } catch {
      return [];
    }
  },
  ['giveaway-public-leaderboard'],
  { tags: ['giveaway'], revalidate: 60 },
);

/** One person's progress and rank. */
export async function myGiveawayStats(c: GiveawayConfig, userId: string) {
  const [mine] = await giveawayLeaderboard(c, 1, userId);
  const qualified = mine?.qualified ?? 0;
  const invited = mine?.invited ?? 0;
  let rank: number | null = null;
  if (mine && invited > 0) {
    const board = await giveawayLeaderboard(c, 500);
    const i = board.findIndex((r) => r.userId === userId);
    rank = i >= 0 ? i + 1 : null;
  }
  return { invited, qualified, rank };
}

export type ReferredRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: Date;
  banned: boolean;
  deposited: number; // kobo, approved, in the giveaway window
  senders: string[];
  qualified: boolean;
  excluded: boolean;
  flags: string[];
};

/** Everyone a referrer brought in during the giveaway, with deposits and warning flags. */
export async function referredBy(c: GiveawayConfig, referrerId: string): Promise<ReferredRow[]> {
  const start = new Date(c.start);
  const end = new Date(c.end);
  const min = Math.round(c.minDeposit * 100);
  const [users, referrerDeposits] = await Promise.all([
    prisma.user.findMany({
      where: { referredById: referrerId, createdAt: { gte: start, lte: end } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, name: true, email: true, phone: true, createdAt: true, banned: true,
        deposits: { where: { status: 'APPROVED', createdAt: { gte: start, lte: end } }, select: { amount: true, approvedAmount: true, senderName: true } },
      },
    }),
    prisma.deposit.findMany({ where: { userId: referrerId, status: 'APPROVED' }, select: { senderName: true } }),
  ]);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  const referrerSenders = new Set(referrerDeposits.map((d) => norm(d.senderName)).filter(Boolean));
  // How often each sender name appears across this person's referrals
  const senderCount = new Map<string, number>();
  for (const u of users) for (const s of new Set(u.deposits.map((d) => norm(d.senderName)).filter(Boolean))) senderCount.set(s, (senderCount.get(s) ?? 0) + 1);

  return users.map((u) => {
    const deposited = u.deposits.reduce((a, d) => a + (d.approvedAmount ?? d.amount), 0);
    const senders = [...new Set(u.deposits.map((d) => d.senderName.trim()).filter(Boolean))];
    const flags: string[] = [];
    if (senders.some((s) => referrerSenders.has(norm(s)))) flags.push('Paid from the referrer’s own bank name');
    const shared = senders.filter((s) => (senderCount.get(norm(s)) ?? 0) > 1);
    if (shared.length) flags.push(`Same sender name as other referrals (${shared[0]})`);
    if (senders.length && !senders.some((s) => norm(s).includes(norm(u.name.split(' ')[0] ?? '')))) flags.push('Sender name doesn’t match account name');
    if (u.banned) flags.push('Banned');
    const excluded = c.excluded.includes(u.id);
    return {
      id: u.id, name: u.name, email: u.email, phone: u.phone, createdAt: u.createdAt, banned: u.banned,
      deposited, senders, excluded, flags,
      qualified: !excluded && !u.banned && deposited >= min,
    };
  });
}

/** Site-wide giveaway totals for the public page. Cached for a minute. */
export const giveawayTotals = unstable_cache(
  async () => {
    const c = await getGiveawayConfig();
    try {
      const rows = await giveawayLeaderboard(c, 5000);
      return {
        counted: rows.reduce((a, r) => a + r.qualified, 0),
        joined: rows.reduce((a, r) => a + r.invited, 0),
        referrers: rows.length,
        thirdPlace: rows[2]?.qualified ?? 0,
        topCount: rows[0]?.qualified ?? 0,
      };
    } catch {
      return { counted: 0, joined: 0, referrers: 0, thirdPlace: 0, topCount: 0 };
    }
  },
  ['giveaway-totals'],
  { tags: ['giveaway'], revalidate: 60 },
);

/** The friends one person referred during the giveaway: first name + initial and status only. */
export async function myReferredFriends(c: GiveawayConfig, userId: string) {
  const start = new Date(c.start);
  const end = new Date(c.end);
  const min = Math.round(c.minDeposit * 100);
  const users = await prisma.user.findMany({
    where: { referredById: userId, createdAt: { gte: start, lte: end } },
    orderBy: { createdAt: 'desc' },
    take: 300,
    select: { id: true, name: true, createdAt: true, banned: true, deposits: { where: { status: 'APPROVED', createdAt: { gte: start, lte: end } }, select: { amount: true, approvedAmount: true } } },
  });
  return users.map((u) => {
    const total = u.deposits.reduce((a, d) => a + (d.approvedAmount ?? d.amount), 0);
    const removed = u.banned || c.excluded.includes(u.id);
    const status: 'counted' | 'partial' | 'waiting' | 'removed' = removed ? 'removed' : total >= min ? 'counted' : total > 0 ? 'partial' : 'waiting';
    return { id: u.id, name: reviewerName(u.name), joined: u.createdAt, status };
  });
}
