import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';

// Profile photo. Only the owner (and admins) can load it. The URL carries ?v=<upload time>.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return new NextResponse('Not found', { status: 404 });
  if (session.uid !== id) {
    const me = await prisma.user.findUnique({ where: { id: session.uid }, select: { role: true } });
    if (me?.role !== 'ADMIN') return new NextResponse('Not found', { status: 404 });
  }
  const img = await prisma.userAvatar.findUnique({ where: { userId: id } });
  if (!img) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(img.data), {
    headers: {
      'Content-Type': img.type,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
