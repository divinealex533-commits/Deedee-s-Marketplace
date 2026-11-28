import Link from 'next/link';
import { BookOpen, KeyRound, Webhook } from 'lucide-react';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { formatDate, naira } from '@/lib/format';
import { revokeApiKey, rotateWebhookSecret, saveWebhook, testWebhook } from '@/app/actions/apikeys';
import SubmitButton from '@/components/SubmitButton';
import CopyButton from '@/components/CopyButton';
import ActionForm from '@/components/ActionForm';
import CreateKeyForm from './CreateKeyForm';
import { SITE_URL } from '@/lib/site';

export const metadata = { title: 'API' };

function keyStatus(k: { approved: boolean; rejectedAt: Date | null; revokedAt: Date | null }): [string, string] {
  if (k.revokedAt) return ['bg-line text-soft', 'Revoked'];
  if (k.rejectedAt) return ['bg-[#3A1520] text-danger', 'Not approved'];
  if (!k.approved) return ['bg-[#3D2E0A] text-warn', 'Waiting for approval'];
  return ['bg-[#0F3B2C] text-success', 'Approved'];
}

export default async function ApiPage() {
  const user = await requireUser();
  const keys = await prisma.apiKey.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } });
  const active = keys.filter((k) => !k.revokedAt && !k.rejectedAt);
  const base = SITE_URL;
  const example = `curl ${base}/api/v1/balance \\\n  -H "Authorization: Bearer YOUR_API_KEY"`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Reseller API</h1>
          <p className="mt-1 max-w-2xl text-muted">
            Connect your own website, app or bot. Check stock, buy and receive logins automatically. Purchases are paid from your wallet ({naira(user.balance)}).
          </p>
        </div>
        <Link href="/docs/api" className="btn btn-ghost"><BookOpen className="h-4 w-4" aria-hidden="true" /> API documentation</Link>
      </div>

      <div className="flex flex-wrap gap-5">
        <section aria-labelledby="new-key" className="card min-w-0 flex-[1_1_320px] p-6">
          <h2 id="new-key" className="mb-1 text-lg font-semibold text-white">Request a key</h2>
          <p className="mb-4 text-sm text-muted">New keys are checked by our team before they work, usually the same day. Keep keys secret: anyone with a key can spend your wallet.</p>
          <CreateKeyForm />
        </section>

        <section aria-labelledby="quick" className="card min-w-0 flex-[1_1_380px] p-6">
          <h2 id="quick" className="mb-3 text-lg font-semibold text-white">Quick start</h2>
          <div className="relative rounded-xl border border-line2 bg-ink p-4">
            <pre className="overflow-x-auto pr-10 font-mono text-[13px] leading-relaxed text-soft"><code>{example}</code></pre>
            <div className="absolute right-2 top-2"><CopyButton value={example} label="Example" /></div>
          </div>
          <p className="mt-3 text-sm text-muted">Replace YOUR_API_KEY with an approved key. See the docs for products, categories, buying and webhooks.</p>
        </section>
      </div>

      <section aria-labelledby="keys" className="card p-6">
        <h2 id="keys" className="mb-4 text-lg font-semibold text-white">Your keys <span className="ml-1 text-sm font-normal text-muted">{active.length} active</span></h2>
        {keys.length ? (
          <ul className="space-y-3">
            {keys.map((k) => {
              const [cls, label] = keyStatus(k);
              return (
                <li key={k.id} className={`flex flex-wrap items-center gap-4 rounded-2xl border border-line2 bg-panel2 p-4 ${k.revokedAt || k.rejectedAt ? 'opacity-60' : ''}`}>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent-text"><KeyRound className="h-5 w-5" aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-semibold text-white">{k.name} <span className={`badge ${cls}`}>{label}</span></div>
                    <div className="font-mono text-[13px] text-muted">{k.prefix}••••••••••••</div>
                  </div>
                  <div className="text-[13px] text-muted">
                    <div>Created {formatDate(k.createdAt)}</div>
                    <div>{k.revokedAt ? `Revoked ${formatDate(k.revokedAt)}` : k.lastUsedAt ? `Last used ${formatDate(k.lastUsedAt)}` : 'Never used'}</div>
                  </div>
                  {!k.revokedAt && !k.rejectedAt && (
                    <form action={revokeApiKey}>
                      <input type="hidden" name="id" value={k.id} />
                      <SubmitButton className="btn btn-danger btn-sm" pendingText="…">Revoke</SubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-6 text-center text-muted">No keys yet.</p>
        )}
      </section>

      <section aria-labelledby="hooks" className="card p-6">
        <h2 id="hooks" className="mb-1 flex items-center gap-2 text-lg font-semibold text-white"><Webhook className="h-5 w-5 text-accent-text" aria-hidden="true" /> Webhooks</h2>
        <p className="mb-4 max-w-2xl text-sm text-muted">
          We’ll POST to your URL when a purchase is delivered or refunded, and when a deposit is approved or rejected. Each request is signed so you can check it came from us (see the docs).
        </p>
        <div className="grid gap-5 lg:grid-cols-2">
          <ActionForm action={saveWebhook} submit="Save webhook" pendingText="Saving…">
            <div>
              <label htmlFor="wh-url" className="label">Your webhook URL (https)</label>
              <input id="wh-url" name="url" type="url" defaultValue={user.webhookUrl ?? ''} placeholder="https://mysite.com/deedees-webhook" className="input" />
              <p className="mt-1.5 text-[13px] text-muted">Leave empty and save to turn webhooks off.</p>
            </div>
          </ActionForm>
          <div className="space-y-3">
            {user.webhookSecret ? (
              <div className="rounded-xl border border-line bg-panel2 p-4">
                <div className="text-sm font-semibold text-white">Signing secret</div>
                <div className="mt-1 flex items-center gap-2"><code className="min-w-0 truncate font-mono text-[13px] text-soft">{user.webhookSecret}</code><CopyButton value={user.webhookSecret} label="Signing secret" /></div>
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-panel2 p-4 text-sm text-muted">Your signing secret appears here after you save a URL.</p>
            )}
            {user.webhookUrl && (
              <div className="grid gap-3 sm:grid-cols-2">
                <ActionForm action={testWebhook} submit="Send a test event" pendingText="Sending…" buttonClass="btn btn-ghost w-full" />
                <ActionForm action={rotateWebhookSecret} submit="New secret" pendingText="…" buttonClass="btn btn-ghost w-full" />
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
