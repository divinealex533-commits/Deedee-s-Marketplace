import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

const MAX_DEVICES = 10;

function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  return !origin || origin === req.nextUrl.origin;
}

function validEndpoint(s: unknown): s is string {
  if (typeof s !== 'string' || s.length > 1000) return false;
  try {
    return new URL(s).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Saves this phone so it can get notifications. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Log in first.' }, { status: 401 });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad request.' }, { status: 403 });
  if (!rateLimit(`push-sub:${session.uid}`, 20, 60 * 60 * 1000)) return NextResponse.json({ error: 'Too many tries. Wait a little.' }, { status: 429 });

  const body = (await req.json().catch(() => null)) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = body?.endpoint;
  const p256dh = body?.keys?.p256dh;
  const auth = body?.keys?.auth;
  if (!validEndpoint(endpoint) || typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) {
    return NextResponse.json({ error: 'Invalid subscription.' }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.pushSubscription.deleteMany({ where: { endpoint } });
    await tx.pushSubscription.create({
      data: { userId: session.uid, endpoint, p256dh, auth, userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300) },
    });
    // Keep only the newest devices
    const old = await tx.pushSubscription.findMany({ where: { userId: session.uid }, orderBy: { createdAt: 'desc' }, skip: MAX_DEVICES, select: { id: true } });
    if (old.length) await tx.pushSubscription.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  });
  return NextResponse.json({ ok: true });
}

/** Stops notifications on this phone. */
export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Log in first.' }, { status: 401 });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad request.' }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (!validEndpoint(body?.endpoint)) return NextResponse.json({ error: 'Invalid subscription.' }, { status: 400 });
  await prisma.pushSubscription.deleteMany({ where: { endpoint: body!.endpoint as string, userId: session.uid } });
  return NextResponse.json({ ok: true });
}
