import { ArrowUpRight, Smartphone } from 'lucide-react';

const VERIFY_URL = 'https://www.deedeeverify.co';

/** Small promo for our virtual numbers website DeeDeeVerify. */
export default function VerifyBanner() {
  return (
    <a
      href={VERIFY_URL}
      target="_blank"
      rel="noopener"
      className="theme-fixed group flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-lg transition hover:-translate-y-0.5 sm:px-5"
      style={{ background: 'linear-gradient(110deg, #053B4A 0%, #0A6E7F 60%, #14B8A6 100%)' }}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
        <Smartphone className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 text-sm leading-snug">
        <span className="font-semibold">Need a virtual number for OTP?</span>{' '}
        <span className="text-white/85">Buy virtual numbers on DeeDeeVerify.</span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-2 text-[13px] font-bold text-[#0A6E7F] transition group-hover:brightness-95">
        <span className="hidden sm:inline">deedeeverify.co</span>
        <span className="sm:hidden">Visit</span>
        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </a>
  );
}
