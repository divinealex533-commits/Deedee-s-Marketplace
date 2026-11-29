import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getGiveawayConfig, giveawayLeaderboard } from '@/lib/giveaway';

export const dynamic = 'force-dynamic';

const cell = (v: string | number) => {
  const s = String(v);
  // Quote, and stop spreadsheet formulas
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export async function GET() {
  const session = await getSession();
  const me = session ? await prisma.user.findUnique({ where: { id: session.uid }, select: { role: true } }) : null;
  if (me?.role !== 'ADMIN') return new NextResponse('Not found', { status: 404 });
  const c = await getGiveawayConfig();
  const rows = await giveawayLeaderboard(c, 5000);
  const lines = [
    ['Rank', 'Name', 'Email', 'Phone', 'Referral code', 'Referred', 'Counted', 'Qualified', 'Deposits by referrals (NGN)'].map(cell).join(','),
    ...rows.map((r, i) => [i + 1, r.name, r.email, r.phone, r.referralCode, r.invited, r.qualified, r.qualified >= c.minReferrals ? 'Yes' : 'No', (r.deposits / 100).toFixed(2)].map(cell).join(',')),
  ];
  return new NextResponse(lines.join('\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="giveaway-leaderboard.csv"', 'Cache-Control': 'no-store' },
  });
}
