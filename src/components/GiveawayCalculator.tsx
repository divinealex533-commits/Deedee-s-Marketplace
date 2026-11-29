'use client';

import { useState } from 'react';

const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;

/** "If I refer N friends…" — progress to the target and referral bonus estimate. */
export default function GiveawayCalculator({ target, minDeposit, percent, maxBonus, bonusOn }: { target: number; minDeposit: number; percent: number; maxBonus: number; bonusOn: boolean }) {
  const [friends, setFriends] = useState(Math.min(50, target));
  const bonusEach = Math.min((minDeposit * percent) / 100, maxBonus);
  const pct = Math.min(100, (friends / target) * 100);
  return (
    <div className="card p-6 sm:p-8">
      <h3 className="font-display text-2xl font-bold text-white">What if you refer…</h3>
      <label htmlFor="calc" className="mt-5 flex items-baseline justify-between">
        <span className="text-muted">Friends who deposit {naira(minDeposit)}+</span>
        <span className="font-display text-4xl font-bold text-white">{friends}</span>
      </label>
      <input
        id="calc"
        type="range"
        min={1}
        max={Math.max(target + 50, 250)}
        value={friends}
        onChange={(e) => setFriends(Number(e.target.value))}
        className="mt-3 w-full accent-accent"
      />
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-panel2 p-4">
          <div className="text-[13px] text-muted">Progress to qualify</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{Math.round(pct)}%</div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gradient-to-r from-accent to-success" style={{ width: `${pct}%` }} /></div>
          <div className="mt-2 text-[13px] text-muted">{friends >= target ? 'You qualify! Now climb to the top 3.' : `${target - friends} more to qualify`}</div>
        </div>
        {bonusOn && (
          <div className="rounded-2xl bg-panel2 p-4">
            <div className="text-[13px] text-muted">Referral bonus you’d also earn</div>
            <div className="mt-1 font-display text-2xl font-bold text-success">{naira(friends * bonusEach)}</div>
            <div className="mt-2 text-[13px] text-muted">{percent}% of each friend’s first deposit (at least {naira(bonusEach)} each), paid to your wallet. Bigger deposits earn more, up to {naira(maxBonus)} each.</div>
          </div>
        )}
      </div>
    </div>
  );
}
