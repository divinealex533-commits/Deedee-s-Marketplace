'use client';

import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { SiTelegram, SiWhatsapp, SiX } from 'react-icons/si';

/** Copy, native share, WhatsApp, Telegram and X for a referral link. */
export default function GiveawayShare({ link, prize }: { link: string; prize: string }) {
  const [copied, setCopied] = useState(false);
  const text = `🏆 I’m in the DeeDee’s Marketplace giveaway: top 3 win an ${prize}! Join with my link and fund your wallet so I can win 🙏`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'DeeDee’s Marketplace giveaway', text, url: link });
    } catch {}
  };
  const btn = 'flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold text-white transition hover:brightness-110';
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-2xl border border-line2 bg-ink p-2 pl-4">
        <code className="min-w-0 flex-1 truncate text-sm text-soft">{link}</code>
        <button type="button" onClick={copy} className="btn btn-primary btn-sm shrink-0" aria-live="polite">
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <a href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`} target="_blank" rel="noopener noreferrer" className={`${btn} bg-whatsapp`}><SiWhatsapp className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>
        <a href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#229ED9]`}><SiTelegram className="h-4 w-4" aria-hidden="true" /> Telegram</a>
        <a href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer" className={`${btn} theme-fixed bg-black`}><SiX className="h-3.5 w-3.5" aria-hidden="true" /> Post on X</a>
        <button type="button" onClick={share} className={`${btn} bg-accent`}><Share2 className="h-4 w-4" aria-hidden="true" /> More…</button>
      </div>
    </div>
  );
}
