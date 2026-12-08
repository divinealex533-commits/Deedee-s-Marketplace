import { ArrowUpRight, Heart, Rocket, TrendingUp, Users } from 'lucide-react';

const ELMA_URL = 'https://www.elmaboost.space';

/** Promo for our sister website ElmaBoost (followers, likes and views). */
export default function SisterSiteBanner({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href={ELMA_URL}
      target="_blank"
      rel="noopener"
      className="theme-fixed group relative flex flex-col gap-4 overflow-hidden rounded-[26px] p-5 text-white shadow-xl transition hover:-translate-y-0.5 sm:flex-row sm:items-center sm:p-6"
      style={{ background: 'linear-gradient(120deg, #4A0E5C 0%, #A3155F 55%, #F0436F 100%)' }}
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-[#FFB2C8]/20 blur-2xl" />

      <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
        <Rocket className="h-7 w-7 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
      </span>

      <span className="relative min-w-0 flex-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
          Our sister website
        </span>
        <span className={`mt-1.5 block font-display font-bold leading-tight ${compact ? 'text-lg' : 'text-xl sm:text-2xl'}`}>
          Do you want to boost your social media account?
        </span>
        <span className="mt-1 block text-sm text-white/85">
          Get real followers, likes and views fast on <strong className="font-semibold text-white">ElmaBoost</strong>.
        </span>
        {!compact && (
          <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/80">
            <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" /> Followers</span>
            <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden="true" /> Likes</span>
            <span className="flex items-center gap-1"><TrendingUp className="h-3.5 w-3.5" aria-hidden="true" /> Views</span>
          </span>
        )}
      </span>

      <span className="relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-5 py-3 text-sm font-bold text-[#A3155F] shadow-lg transition group-hover:brightness-95">
        Visit elmaboost.space <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </a>
  );
}
