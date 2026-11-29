'use client';

import { useEffect, useState } from 'react';

/** Days / hours / minutes / seconds until a date. */
export default function GiveawayCountdown({ until, label = 'Ends in' }: { until: string; label?: string }) {
  const end = new Date(until).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, end - (now ?? end));
  const parts = [
    ['Days', Math.floor(left / 86400000)],
    ['Hours', Math.floor(left / 3600000) % 24],
    ['Mins', Math.floor(left / 60000) % 60],
    ['Secs', Math.floor(left / 1000) % 60],
  ] as const;
  return (
    <div>
      <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{label}</p>
      <div className="flex gap-2" role="timer" aria-live="off" aria-label={now === null ? label : `${parts[0][1]} days ${parts[1][1]} hours left`}>
        {parts.map(([k, v]) => (
          <div key={k} className="min-w-[64px] rounded-2xl bg-white/15 px-3 py-2 text-center backdrop-blur">
            <div className="font-display text-3xl font-bold tabular-nums">{now === null ? '–' : String(v).padStart(2, '0')}</div>
            <div className="text-[11px] font-semibold uppercase text-white/70">{k}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
