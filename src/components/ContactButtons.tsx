import { SiTelegram } from 'react-icons/si';
import { site, supportLink, telegramChannelLink } from '@/lib/site';

/** Telegram support + channel buttons side by side. */
export default function ContactButtons() {
  return (
    <div className="grid grid-cols-2 gap-2">
      <a href={supportLink('Hello, I need help with DeeDee’s Marketplace')} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-3 py-3 text-sm font-semibold text-white hover:opacity-90">
        <SiTelegram className="h-4 w-4" aria-hidden="true" /> Support
      </a>
      <a href={telegramChannelLink} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl border border-[#229ED9] px-3 py-3 text-sm font-semibold text-white hover:opacity-90">
        <SiTelegram className="h-4 w-4" aria-hidden="true" /> Channel
      </a>
      <span className="sr-only">Support on Telegram: @{site.telegram}</span>
    </div>
  );
}
