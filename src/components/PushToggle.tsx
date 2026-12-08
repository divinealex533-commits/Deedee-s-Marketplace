'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Check, Loader2, Share, Smartphone } from 'lucide-react';

type State = 'loading' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

function keyBytes(b64url: string) {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const raw = atob((b64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** "Turn on phone notifications" card. Works once the site is installed as an app (on iPhone) or in Chrome/Android. */
export default function PushToggle({ publicKey, what }: { publicKey: string; what: string }) {
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setState(ios && !standalone ? 'ios-install' : 'unsupported');
        return;
      }
      if (ios && !standalone) { setState('ios-install'); return; }
      if (Notification.permission === 'denied') { setState('denied'); return; }
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        const sub = await reg.pushManager.getSubscription();
        setState(sub && Notification.permission === 'granted' ? 'on' : 'off');
      } catch {
        setState('unsupported');
      }
    })();
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'denied' : 'off'); return; }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey).buffer as ArrayBuffer });
      const res = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not save this phone.');
      setState('on');
      setMsg({ ok: true, text: 'Notifications are on for this phone.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState('off');
      setMsg({ ok: true, text: 'Notifications are off for this phone.' });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/push/test', { method: 'POST' });
      const j = await res.json().catch(() => ({}));
      setMsg(j.ok ? { ok: true, text: 'Test sent. It should pop up in a few seconds.' } : { ok: false, text: j.error || 'The test didn’t go through. Turn notifications off and on again.' });
    } finally {
      setBusy(false);
    }
  }

  if (state === 'loading') return null;

  return (
    <section aria-labelledby="push-h" className="card p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${state === 'on' ? 'bg-[#0F3B2C] text-success' : 'bg-accent/15 text-accent-text'}`}>
          {state === 'on' ? <BellRing className="h-6 w-6" aria-hidden="true" /> : state === 'denied' ? <BellOff className="h-6 w-6" aria-hidden="true" /> : <Bell className="h-6 w-6" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="push-h" className="flex flex-wrap items-center gap-2 font-semibold text-white">
            Phone notifications
            {state === 'on' && <span className="badge bg-[#0F3B2C] text-success"><Check className="h-3.5 w-3.5" aria-hidden="true" /> On</span>}
          </h2>
          <p className="mt-1 text-sm text-muted">Get a notification on this phone {what}, even when the app is closed.</p>

          {state === 'ios-install' && (
            <div className="mt-3 rounded-2xl border border-line2 bg-panel2 p-4 text-sm text-soft">
              <p className="flex items-center gap-2 font-semibold text-white"><Smartphone className="h-4 w-4" aria-hidden="true" /> On iPhone, install the app first:</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Open this site in <strong className="text-white">Safari</strong>.</li>
                <li>Tap <Share className="inline h-4 w-4 align-[-2px]" aria-label="Share" /> <strong className="text-white">Share</strong>, then <strong className="text-white">Add to Home Screen</strong>.</li>
                <li>Open the app from your home screen and come back to this page.</li>
              </ol>
            </div>
          )}
          {state === 'unsupported' && <p className="mt-3 text-sm text-soft">This browser can’t show notifications. Use Chrome on Android, or install the app on iPhone (Safari → Share → Add to Home Screen).</p>}
          {state === 'denied' && <p className="mt-3 text-sm text-soft">Notifications are blocked for this site. Allow them in your phone’s settings for this app/browser, then reload this page.</p>}

          {(state === 'off' || state === 'on') && (
            <div className="mt-4 flex flex-wrap gap-2">
              {state === 'off' ? (
                <button type="button" onClick={turnOn} disabled={busy} className="btn btn-primary">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />} Turn on notifications
                </button>
              ) : (
                <>
                  <button type="button" onClick={test} disabled={busy} className="btn btn-primary">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <BellRing className="h-4 w-4" aria-hidden="true" />} Send a test
                  </button>
                  <button type="button" onClick={turnOff} disabled={busy} className="btn btn-ghost">Turn off</button>
                </>
              )}
            </div>
          )}
          {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</p>}
        </div>
      </div>
    </section>
  );
}
