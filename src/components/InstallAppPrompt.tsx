'use client';

import { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const KEY = 'dd-install-hidden-until';

/**
 * "Install the app" card for logged-in users.
 * Android/Chrome: one tap installs. iPhone: shows the Safari steps (Share → Add to Home Screen).
 * Hidden when already installed, or for two weeks after "Not now".
 */
export default function InstallAppPrompt() {
  const [mode, setMode] = useState<'hidden' | 'android' | 'ios'>('hidden');
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return;
    try {
      if (Number(localStorage.getItem(KEY) || 0) > Date.now()) return;
    } catch { /* private mode */ }

    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document);
    if (ios) { setMode('ios'); return; }

    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); setMode('android'); };
    const onInstalled = () => setMode('hidden');
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  const hide = () => {
    setMode('hidden');
    try { localStorage.setItem(KEY, String(Date.now() + 14 * 86400000)); } catch { /* private mode */ }
  };

  async function install() {
    if (!evt) return;
    await evt.prompt();
    const r = await evt.userChoice.catch(() => null);
    if (r?.outcome === 'accepted') setMode('hidden');
    setEvt(null);
  }

  if (mode === 'hidden') return null;
  const iosSafari = mode === 'ios' && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);

  return (
    <section aria-label="Install the app" className="theme-fixed relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#2A1A8F] via-[#4B2FD0] to-[#6246EA] p-5 text-white shadow-xl">
      <button type="button" onClick={hide} aria-label="Not now" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl text-white/70 hover:bg-white/15 hover:text-white">
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="flex items-start gap-4 pr-8">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
          <Smartphone className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-lg font-bold leading-tight">Install the DeeDee’s app</p>
          <p className="mt-1 text-sm text-white/85">Open it from your home screen in one tap and get phone notifications.</p>

          {mode === 'android' && (
            <button type="button" onClick={install} className="btn mt-3 bg-white font-semibold text-[#2A1A8F] hover:bg-white/90">
              <Download className="h-4 w-4" aria-hidden="true" /> Install app
            </button>
          )}

          {mode === 'ios' && !steps && (
            <button type="button" onClick={() => setSteps(true)} className="btn mt-3 bg-white font-semibold text-[#2A1A8F] hover:bg-white/90">
              <PlusSquare className="h-4 w-4" aria-hidden="true" /> Show me how
            </button>
          )}
          {mode === 'ios' && steps && (
            <ol className="mt-3 space-y-2 text-sm">
              {!iosSafari && <li className="rounded-xl bg-black/20 px-3 py-2">First open <strong>deedeesmarketplace.org</strong> in <strong>Safari</strong>. Other iPhone browsers can’t install apps.</li>}
              <li className="flex items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-bold">1</span> Tap the <Share className="inline h-4 w-4" aria-label="Share" /> <strong>Share</strong> button at the bottom of Safari.</li>
              <li className="flex items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-bold">2</span> Scroll and tap <PlusSquare className="inline h-4 w-4" aria-hidden="true" /> <strong>Add to Home Screen</strong>.</li>
              <li className="flex items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-bold">3</span> Tap <strong>Add</strong>, then open the app from your home screen.</li>
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
