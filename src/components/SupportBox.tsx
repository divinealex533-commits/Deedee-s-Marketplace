import { Mail, MessageCircle, Send, ShieldCheck, Zap } from 'lucide-react';
import { site, telegramChannelLink, whatsappLink } from '@/lib/site';

/** "Need help?" card with WhatsApp, Telegram and email. */
export function SupportBox({ title = 'Need help?', message = 'Hello, I need help with DeeDee’s Marketplace' }: { title?: string; message?: string }) {
  const row = 'flex items-center gap-3 rounded-xl px-2 py-2 text-[15px] font-medium text-soft transition hover:bg-panel2 hover:text-white';
  return (
    <section aria-label={title} className="card p-5">
      <h2 className="mb-2 font-semibold text-white">{title}</h2>
      <div className="grid gap-1 sm:grid-cols-3">
        <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" className={row}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-whatsapp text-white"><MessageCircle className="h-4 w-4" aria-hidden="true" /></span>
          WhatsApp {site.whatsappDisplay}
        </a>
        <a href={telegramChannelLink} target="_blank" rel="noopener noreferrer" className={row}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#229ED9] text-white"><Send className="h-4 w-4" aria-hidden="true" /></span>
          Telegram channel
        </a>
        <a href={`mailto:${site.email}`} className={`${row} min-w-0`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent-text"><Mail className="h-4 w-4" aria-hidden="true" /></span>
          <span className="min-w-0 truncate">{site.email}</span>
        </a>
      </div>
    </section>
  );
}

/** Refund / instant delivery / real support, as three small tiles. */
export function TrustBadges() {
  const items = [
    { icon: ShieldCheck, label: 'Refund if not delivered' },
    { icon: Zap, label: 'Instant delivery' },
    { icon: MessageCircle, label: 'Real support' },
  ];
  return (
    <ul className="grid grid-cols-3 gap-2">
      {items.map(({ icon: Icon, label }) => (
        <li key={label} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-panel2 px-2 py-3 text-center text-[12px] font-semibold text-soft">
          <Icon className="h-5 w-5 text-accent-text" aria-hidden="true" /> {label}
        </li>
      ))}
    </ul>
  );
}
