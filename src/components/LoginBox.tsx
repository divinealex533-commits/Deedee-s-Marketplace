'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((k) => (k === key ? null : k)), 1500);
    } catch {}
  };
  return { copied, copy };
}

/** Delivered logins: dark box with Copy all, Copy per login, and a .txt download. */
export default function LoginBox({ items, filename = 'logins', download = true }: { items: string[]; filename?: string; download?: boolean }) {
  const { copied, copy } = useCopy();
  const all = items.join('\n');
  const save = () => {
    const url = URL.createObjectURL(new Blob([all + '\n'], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename.replace(/[^\w.-]+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const btn = 'shrink-0 rounded-md px-1.5 py-1 font-mono text-[13px] font-semibold uppercase tracking-[0.14em] text-[#A5A8FF] transition hover:bg-white/10 hover:text-white';

  return (
    <div className="space-y-3">
      <section aria-labelledby="creds-h" className="theme-fixed rounded-2xl border border-white/10 bg-[#070B17] p-5 text-white shadow-lg shadow-black/20 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="creds-h" className="font-display text-lg font-bold sm:text-xl">Account credentials</h2>
          <button type="button" onClick={() => copy('all', all)} className={btn} aria-label="Copy all logins">
            {copied === 'all' ? 'Copied ✓' : 'Copy all'}
          </button>
        </div>
        <ul className="mt-4 divide-y divide-white/10">
          {items.map((line, i) => (
            <li key={i} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              {items.length > 1 && <span className="w-6 shrink-0 self-start pt-0.5 font-mono text-[12px] text-white/40">{i + 1}</span>}
              <code className="min-w-0 flex-1 select-all whitespace-pre-wrap break-all font-mono text-[15px] leading-relaxed text-[#4ADE80]">{line}</code>
              <button type="button" onClick={() => copy(`l${i}`, line)} className={btn} aria-label={`Copy login ${i + 1}`}>
                {copied === `l${i}` ? '✓' : 'Copy'}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-5 font-mono text-[12.5px] leading-relaxed text-white/50">
          Keep these safe. Change the password as soon as you log in, and treat every login:password line as a live account.
        </p>
      </section>
      {download && (
        <button type="button" onClick={save} className="btn btn-ghost w-full py-3.5 text-base">
          <Download className="h-5 w-5" aria-hidden="true" /> Download .txt
        </button>
      )}
    </div>
  );
}
