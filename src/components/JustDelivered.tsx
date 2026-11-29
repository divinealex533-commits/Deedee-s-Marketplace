import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import { timeAgo } from '@/lib/format';

/** Real deliveries from the last 30 days: product name and when. Never who bought it. */
const getRecentDeliveries = unstable_cache(
  async () => {
    try {
      const rows = await prisma.order.findMany({
        where: { status: { not: 'REFUNDED' }, createdAt: { gte: new Date(Date.now() - 30 * 86400000) } },
        orderBy: { createdAt: 'desc' },
        take: 12,
        select: { id: true, createdAt: true, listing: { select: { title: true } } },
      });
      return rows.map((r) => ({ id: r.id, title: r.listing.title, at: r.createdAt.toISOString() }));
    } catch {
      return [];
    }
  },
  ['just-delivered'],
  { revalidate: 60 },
);

export default async function JustDelivered() {
  const items = await getRecentDeliveries();
  if (!items.length) return null; // nothing real to show yet
  const row = items.map((i) => (
    <span key={i.id} className="flex shrink-0 items-center gap-3 whitespace-nowrap pr-6 text-[15px] text-soft">
      <span className="max-w-[260px] truncate font-medium text-white">{i.title}</span>
      <span className="h-5 w-px bg-line2" aria-hidden="true" />
      <span className="text-muted">{timeAgo(new Date(i.at))}</span>
    </span>
  ));

  return (
    <section aria-label="Recently delivered orders" className="container-x pt-4">
      <div className="flex items-stretch overflow-hidden rounded-2xl border border-line2 bg-panel shadow-lg shadow-black/20">
        <div className="flex shrink-0 items-center gap-2.5 border-r border-success/40 bg-[#0F3B2C]/70 px-4 py-3">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-pulse-dot rounded-full bg-success" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
          </span>
          <span className="text-[13px] font-bold uppercase tracking-wide text-success">Just delivered</span>
        </div>
        <div className="fade-x min-w-0 flex-1 overflow-hidden py-3 pl-4">
          {/* Screen readers get a plain list; the moving copy is hidden from them */}
          <ul className="sr-only">
            {items.map((i) => <li key={i.id}>{i.title}, {timeAgo(new Date(i.at))}</li>)}
          </ul>
          <div aria-hidden="true" className="flex w-max animate-marquee hover:[animation-play-state:paused]">
            {row}
            {row.map((el, n) => <span key={`b${n}`} className="flex shrink-0">{el}</span>)}
          </div>
        </div>
      </div>
    </section>
  );
}
