import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';
import { pushToUsers } from '@/lib/push';

export const dynamic = 'force-dynamic';

/** Sends a test notification to the logged-in person's phones. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Log in first.' }, { status: 401 });
  const origin = req.headers.get('origin');
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: 'Bad request.' }, { status: 403 });
  if (!rateLimit(`push-test:${session.uid}`, 5, 10 * 60 * 1000)) return NextResponse.json({ error: 'Too many tests. Try again in a few minutes.' }, { status: 429 });
  const sent = await pushToUsers([session.uid], {
    title: '🔔 Notifications are on',
    body: 'This is how you’ll hear about new sales and requests on DeeDee’s Marketplace.',
    url: session.role === 'ADMIN' ? '/admin' : '/dashboard/seller',
    tag: 'test',
  });
  return NextResponse.json({ ok: sent > 0, sent });
}
