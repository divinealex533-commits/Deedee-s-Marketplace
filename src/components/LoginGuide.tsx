'use client';

import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';

type Kind = 'login' | 'password' | 'twofa' | 'link' | 'token' | 'email' | 'extra';
type Part = { kind: Kind; value: string };

const LOGIN_URL: [RegExp, string, string][] = [
  [/instagram/i, 'https://www.instagram.com/accounts/login/', 'Instagram'],
  [/tiktok/i, 'https://www.tiktok.com/login', 'TikTok'],
  [/facebook/i, 'https://www.facebook.com/login', 'Facebook'],
  [/snap/i, 'https://accounts.snapchat.com/', 'Snapchat'],
  [/gmail|google|youtube/i, 'https://accounts.google.com/', 'Google'],
  [/linkedin/i, 'https://www.linkedin.com/login', 'LinkedIn'],
  [/reddit/i, 'https://www.reddit.com/login', 'Reddit'],
  [/discord/i, 'https://discord.com/login', 'Discord'],
  [/telegram/i, 'https://web.telegram.org/', 'Telegram'],
  [/twitter|\bx\b/i, 'https://x.com/login', 'X (Twitter)'],
];

/** Splits login:password:extra… into labelled parts (keeps https:// links whole). */
export function splitLogin(line: string): Part[] {
  const [first, ...noteLines] = line.split('\n');
  const raw = first.split(/[:|]/);
  const tokens: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (/^https?$/i.test(raw[i]) && raw[i + 1]?.startsWith('//')) {
      tokens.push(`${raw[i]}:${raw[i + 1]}`);
      i++;
    } else if (raw[i].trim()) tokens.push(raw[i].trim());
  }
  const parts: Part[] = tokens.map((v, i): Part => {
    if (i === 0) return { kind: 'login', value: v };
    if (i === 1) return { kind: 'password', value: v };
    if (/^https?:\/\//i.test(v)) return { kind: 'link', value: v };
    if (/^[A-Z2-7]{16,64}$/.test(v.replace(/\s/g, ''))) return { kind: 'twofa', value: v };
    if (/^[a-f0-9]{32,}$/i.test(v) || v.length > 60) return { kind: 'token', value: v };
    if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) return { kind: 'email', value: v };
    return { kind: 'extra', value: v };
  });
  const notes = noteLines.join('\n').trim();
  if (notes) parts.push({ kind: 'extra', value: notes });
  return parts;
}

const LABEL: Record<Kind, string> = {
  login: 'Username / email',
  password: 'Password',
  twofa: '2FA key',
  link: 'Profile link',
  token: 'Auth token',
  email: 'Recovery email',
  extra: 'Extra details',
};

function Field({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</div>
        <div className="whitespace-pre-wrap break-all font-mono text-[14px] text-white">{value}</div>
      </div>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          } catch {}
        }}
        className="btn btn-ghost btn-sm shrink-0"
        aria-label={`Copy ${label}`}
      >
        {done ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/** Numbered "how to log in" steps for a delivered login, with each part copyable on its own. */
export default function LoginGuide({ items, platform }: { items: string[]; platform: string }) {
  const [pick, setPick] = useState(0);
  const parts = splitLogin(items[pick] ?? '');
  const of = (k: Kind) => parts.filter((p) => p.kind === k);
  const login = of('login')[0];
  const password = of('password')[0];
  const twofa = of('twofa')[0];
  const link = of('link')[0];
  const token = of('token')[0];
  const others = [...of('email'), ...of('extra')];
  const site = LOGIN_URL.find(([re]) => re.test(platform));
  const app = site?.[2] ?? platform;

  const steps: { title: string; body: ReactNode }[] = [];
  if (login) steps.push({ title: 'Copy the username or email', body: <Field label={LABEL.login} value={login.value} /> });
  if (password) steps.push({ title: 'Copy the password', body: <Field label={LABEL.password} value={password.value} /> });
  steps.push({
    title: `Open ${app} and log in`,
    body: (
      <>
        <p className="text-sm text-muted">Paste the username and password on the login page. Use a fresh browser or the official app.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {site && <a href={site[1]} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">Open {app} login</a>}
          {link && <a href={link.value} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">View the profile</a>}
        </div>
      </>
    ),
  });
  if (twofa)
    steps.push({
      title: 'If it asks for a code, use the 2FA key',
      body: (
        <>
          <p className="text-sm text-muted">Open Google Authenticator (or any authenticator app), tap +, choose “Enter a setup key”, and paste this key. Type the 6-digit code it shows.</p>
          <Field label={LABEL.twofa} value={twofa.value} />
        </>
      ),
    });
  if (others.length)
    steps.push({
      title: 'Keep these details handy',
      body: (
        <>
          <p className="text-sm text-muted">You may need these if the site asks to confirm the account.</p>
          {others.map((p, i) => <Field key={i} label={LABEL[p.kind]} value={p.value} />)}
        </>
      ),
    });
  if (token)
    steps.push({
      title: 'Auth token (optional)',
      body: (
        <>
          <p className="text-sm text-muted">Only needed for tools that log in with a token. If you’re logging in normally, skip this.</p>
          <Field label={LABEL.token} value={token.value} />
        </>
      ),
    });
  steps.push({
    title: 'Secure the account',
    body: <p className="text-sm text-muted">Once you’re in, change the password and turn on your own 2FA. Then come back and tap <b className="text-white">It works</b>, or report a problem if it didn’t log in.</p>,
  });

  return (
    <section aria-labelledby="guide-h" className="card p-5 sm:p-6">
      <h2 id="guide-h" className="font-display text-xl font-bold text-white">How to log in, step by step</h2>
      {items.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Choose a login">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={pick === i}
              onClick={() => setPick(i)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${pick === i ? 'border-accent bg-accent text-white' : 'border-line2 text-soft hover:text-white'}`}
            >
              Login {i + 1}
            </button>
          ))}
        </div>
      )}
      <ol className="mt-4 space-y-5">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">{i + 1}</span>
            <div className="min-w-0 flex-1 pt-1">
              <h3 className="font-semibold text-white">{s.title}</h3>
              <div className="mt-1">{s.body}</div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
