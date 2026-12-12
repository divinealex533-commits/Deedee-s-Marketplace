import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { sendWebhook } from './webhooks';
import { notifyUser } from './push';
import { naira as formatNaira } from './format';
import { prisma } from './db';
import { decrypt, encrypt, encryptSecret } from './crypto';

/**
 * JosixLog supplier (https://josixlog.com/api/v1).
 * Their products are imported as listings priced at their price + our markup.
 * Customers pay from their wallet; we buy from JosixLog and deliver the logins.
 */
export const SUPPLIER = 'josix';
const BASE = 'https://josixlog.com/api/v1';

/** Product words we refuse to import (stolen accounts, scam/fraud tools, non-consensual imagery). */
const BLOCKED = /hack(ed)?\b|stolen|cracked|carding|\bcvv\b|fullz|bank ?logs?|fake (bank|balance|alert)|flip(ping)? (bank|money)|undress|nudif|cloth(es)? remov|deep ?nude|spoof|phish|keylog|\bcc dump|sim swap|brut(e|es|ed|ing)\b|stealer|combo ?list/i;

export type JosixConfig = { apiKey: string; markup: number; rate: number; webhookSecret: string; enabled: boolean; lastSync: string | null; lastSyncNote: string };
const DEFAULTS: JosixConfig = { apiKey: '', markup: 3000, rate: 24, webhookSecret: '', enabled: false, lastSync: null, lastSyncNote: '' };

export async function getJosixConfig(): Promise<JosixConfig> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'josix' } });
    if (!row) return DEFAULTS;
    const v = { ...DEFAULTS, ...JSON.parse(row.value) } as JosixConfig & { apiKeyEnc?: string; webhookSecretEnc?: string };
    return {
      ...v,
      apiKey: v.apiKeyEnc ? safeDecrypt(v.apiKeyEnc) : '',
      webhookSecret: v.webhookSecretEnc ? safeDecrypt(v.webhookSecretEnc) : '',
    };
  } catch {
    return DEFAULTS;
  }
}

function safeDecrypt(s: string) {
  try {
    return decrypt(s);
  } catch {
    return '';
  }
}

/** Keys are stored encrypted, never in plain text. */
export async function saveJosixConfig(c: JosixConfig) {
  const { apiKey, webhookSecret, ...rest } = c;
  const value = JSON.stringify({ ...rest, apiKeyEnc: apiKey ? encrypt(apiKey) : '', webhookSecretEnc: webhookSecret ? encrypt(webhookSecret) : '' });
  await prisma.setting.upsert({ where: { key: 'josix' }, create: { key: 'josix', value }, update: { value } });
}

type ApiResult = { ok: boolean; status: number; body: Record<string, unknown> | null; network?: boolean };

async function call(apiKey: string, method: 'GET' | 'POST', path: string, body?: unknown, idempotencyKey?: string): Promise<ApiResult> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: res.ok, status: res.status, body: json };
  } catch {
    return { ok: false, status: 0, body: null, network: true };
  }
}

const msg = (r: ApiResult) => String(r.body?.message ?? (r.network ? 'Could not reach JosixLog.' : `JosixLog error ${r.status}`));

/** Supplier wallet balance in kobo, or an error message. */
export async function josixBalance(apiKey: string, rate?: number): Promise<{ ok: true; kobo: number } | { ok: false; error: string }> {
  const perUnit = rate ?? (await getJosixConfig()).rate;
  const r = await call(apiKey, 'GET', '/wallet');
  if (!r.ok) return { ok: false, error: msg(r) };
  const d = (r.body?.data ?? {}) as { balance_cents?: number; balance?: number };
  const units = typeof d.balance_cents === 'number' ? d.balance_cents : Number(d.balance ?? 0) * 100;
  return { ok: true, kobo: toKobo(units, perUnit) };
}

/** Finds the list in a reply, whether it is data: [...] or data: { items/products/data: [...] }. */
function asList(body: unknown): Record<string, unknown>[] {
  const seen = new Set<unknown>();
  const find = (v: unknown, depth: number): unknown[] | null => {
    if (Array.isArray(v)) return v;
    if (!v || typeof v !== 'object' || depth > 3 || seen.has(v)) return null;
    seen.add(v);
    const o = v as Record<string, unknown>;
    for (const k of ['data', 'items', 'products', 'categories', 'results', 'records', 'rows', 'list']) {
      if (k in o) {
        const r = find(o[k], depth + 1);
        if (r) return r;
      }
    }
    return null;
  };
  return (find(body, 0) ?? []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
}

/** Last page number if the reply says (Laravel-style meta.last_page etc.), else null. */
function lastPage(body: Record<string, unknown> | null): number | null {
  if (!body) return null;
  const d = (body.data && !Array.isArray(body.data) ? body.data : {}) as Record<string, unknown>;
  const meta = (body.meta ?? d.meta ?? body.pagination ?? d.pagination ?? {}) as Record<string, unknown>;
  const v = Number(meta.last_page ?? meta.total_pages ?? meta.pages ?? body.last_page ?? d.last_page ?? body.total_pages ?? d.total_pages);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Pagination info wherever it sits in the reply. */
function nextCursor(body: Record<string, unknown> | null): string | null {
  if (!body) return null;
  const d = (body.data && !Array.isArray(body.data) ? body.data : {}) as Record<string, unknown>;
  const meta = (body.meta ?? d.meta ?? {}) as Record<string, unknown>;
  const more = body.has_more ?? d.has_more ?? meta.has_more;
  const next = body.next_cursor ?? d.next_cursor ?? meta.next_cursor;
  if (more !== false && typeof next === 'string' && next) return next;
  const links = (body.links ?? d.links ?? meta.links ?? {}) as Record<string, unknown>;
  const href = typeof links.next === 'string' ? links.next : '';
  const m = href.match(/[?&]cursor=([^&]+)/);
  return m ? decodeURIComponent(m[1]!) : null;
}

const num = (...vals: unknown[]) => {
  for (const v of vals) {
    const n = typeof v === 'string' ? Number(v.replace(/[^\d.]/g, '')) : typeof v === 'number' ? v : NaN;
    if (Number.isFinite(n)) return n;
  }
  return NaN;
};

/**
 * JosixLog's API price unit is not kobo: "Fresh Proton Mail" comes through as 10 but costs ₦240 on JosixLog,
 * so each unit is worth `rate` naira (default 24). Returns kobo.
 */
export function toKobo(units: number, rate: number) {
  return Math.max(0, Math.round(units * (Number.isFinite(rate) && rate > 0 ? rate : 24) * 100));
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
/** Turns "&amp;" and "&#39;" back into normal characters and strips HTML tags. */
export function decodeText(t: string) {
  return t
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .trim();
}

/** One product in our shape, whatever field names JosixLog uses. */
function normalise(p: Record<string, unknown>): JProduct | null {
  const id = p.id ?? p.product_id ?? p.slug;
  if (id == null) return null;
  const cents = num(p.price_cents, p.amount_cents);
  const naira = num(p.price, p.amount, p.selling_price, p.unit_price);
  const price_cents = Number.isFinite(cents) ? cents : Number.isFinite(naira) ? Math.round(naira * 100) : NaN;
  if (!Number.isFinite(price_cents)) return null;
  // Some sellers on JosixLog price in naira, others in dollars: use the product's own currency when it says
  const cur = String(p.currency ?? p.currency_code ?? p.price_currency ?? (p.price_cents_currency as string) ?? '').trim().toUpperCase();
  // JosixLog also sends its own naira price (market_price_cents, in kobo): use that when it's there
  const ngnKobo = String(p.market_price_currency ?? '').toUpperCase() === 'NGN' ? num(p.market_price_cents) : NaN;
  const stock = num(p.stock_value, p.stock, p.available_stock, p.quantity, p.qty);
  return {
    id: id as string | number,
    title: decodeText(decodeText(String(p.title ?? p.name ?? 'Product'))) || 'Product',
    description: decodeText(decodeText(String(p.description ?? p.details ?? ''))),
    category_id: Number.isFinite(num(p.category_id)) ? num(p.category_id) : undefined,
    provider_category: typeof p.provider_category === 'string' ? p.provider_category : typeof p.category === 'string' ? p.category : undefined,
    price_cents: Number.isFinite(ngnKobo) && ngnKobo > 0 ? ngnKobo : price_cents,
    currency: Number.isFinite(ngnKobo) && ngnKobo > 0 ? 'NGN' : cur || undefined,
    stock_value: Number.isFinite(stock) ? stock : 0,
    is_out_of_stock: p.is_out_of_stock === true || p.in_stock === false,
    is_active: p.is_active !== false && p.active !== false && p.status !== 'inactive',
  };
}

type JProduct = { id: number | string; currency?: string; title?: string; description?: string; category_id?: number; provider_category?: string; price_cents?: number; stock_value?: number; is_out_of_stock?: boolean; is_active?: boolean };

/** Platform icon for an imported product, guessed from its title or category. */
function guessPlatform(...texts: (string | undefined)[]) {
  const hay = texts.filter(Boolean).join(' ').toLowerCase();
  const rules: [RegExp, string][] = [
    [/insta/, 'Instagram'], [/tik ?tok/, 'TikTok'], [/face ?book|\bfb\b/, 'Facebook'], [/twitter|\bx\b/, 'X (Twitter)'],
    [/you ?tube/, 'YouTube'], [/snap/, 'Snapchat'], [/telegram/, 'Telegram'], [/whats ?app/, 'WhatsApp'], [/discord/, 'Discord'],
    [/threads/, 'Threads'], [/reddit/, 'Reddit'], [/pinterest/, 'Pinterest'], [/twitch/, 'Twitch'], [/netflix/, 'Netflix'],
    [/spotify/, 'Spotify'], [/google ?voice/, 'Google Voice'], [/gmail/, 'Gmail'], [/text ?now/, 'TextNow'], [/text ?plus/, 'TextPlus'],
    [/linked ?in/, 'LinkedIn'], [/hotmail|outlook/, 'Hotmail'], [/vpn/, 'VPN'],
  ];
  return rules.find(([re]) => re.test(hay))?.[1] ?? 'Other';
}

/**
 * Imports / refreshes every JosixLog product as a listing.
 * New products are added visible; products you hid stay hidden; price = their price + markup.
 */
export async function syncJosix(): Promise<{ ok: true; added: number; updated: number; total: number } | { ok: false; error: string }> {
  const cfg = await getJosixConfig();
  if (!cfg.apiKey) return { ok: false, error: 'Add your JosixLog API key first.' };

  // Their category names, to match your categories (Admin → Categories) by name
  const catRes = await call(cfg.apiKey, 'GET', '/categories');
  const theirCats = new Map<number, string>();
  if (catRes.ok) for (const c of asList(catRes.body)) if (c.id != null && typeof c.name === 'string') theirCats.set(Number(c.id), c.name);
  const ourCats = await prisma.category.findMany({ select: { id: true, name: true } });
  const catByName = new Map(ourCats.map((c) => [c.name.toLowerCase(), c.id]));

  const products: JProduct[] = [];
  let cursor = '';
  let r0Keys = '';
  // Page through the catalogue. JosixLog may page by cursor, by page number, or with a "next" link,
  // so we follow whichever it gives and stop when a page brings nothing new.
  const seenIds = new Set<string>();
  const samples: Record<string, unknown>[] = [];
  let pageNo = 1;
  for (let i = 0; i < 60; i++) {
    const q = cursor
      ? `limit=100&cursor=${encodeURIComponent(cursor)}`
      : `limit=100&per_page=100&page=${pageNo}`;
    const r = await call(cfg.apiKey, 'GET', `/products?${q}`);
    if (!r.ok) {
      if (i === 0) return { ok: false, error: msg(r) };
      break; // keep what we already have
    }
    if (i === 0 && r.body) {
      const d = r.body.data;
      r0Keys = [...Object.keys(r.body), ...(d && typeof d === 'object' && !Array.isArray(d) ? Object.keys(d).map((k) => `data.${k}`) : [])].join(', ').slice(0, 200);
    }
    const list = asList(r.body);
    let fresh = 0;
    for (const raw of list) {
      // Keep a few raw products so the admin can see exactly which price fields JosixLog sends
      const t = String(raw.title ?? raw.name ?? '');
      if (samples.length < 8 && (samples.length < 2 || /proton|google voice|chatgpt|aged 2013/i.test(t))) {
        samples.push(Object.fromEntries(Object.entries(raw).filter(([k]) => !/desc|detail|image|html|body/i.test(k)).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 80) : v])));
      }
      const p = normalise(raw);
      if (!p || seenIds.has(String(p.id))) continue;
      seenIds.add(String(p.id));
      products.push(p);
      fresh++;
    }
    if (fresh === 0) break;
    const next = nextCursor(r.body);
    if (next && next !== cursor) {
      cursor = next;
      continue;
    }
    cursor = '';
    if (lastPage(r.body) !== null && pageNo >= (lastPage(r.body) as number)) break;
    if (list.length < 20 && lastPage(r.body) === null) break; // a short page means the end
    pageNo++;
  }

  if (!products.length) {
    const shape = r0Keys ? ` (reply had: ${r0Keys})` : '';
    await saveJosixConfig({ ...cfg, lastSync: new Date().toISOString(), lastSyncNote: `0 products found${shape}` });
    return { ok: false, error: `JosixLog sent no products we could read${shape}. Check your key has the catalog:read permission, then send a screenshot of this message to support.` };
  }

  const existing = await prisma.listing.findMany({
    where: { supplier: SUPPLIER },
    select: { id: true, supplierProductId: true, title: true, description: true, price: true, supplierCost: true, supplierStock: true },
  });
  const byPid = new Map(existing.map((l) => [l.supplierProductId, l]));
  const seen = new Set<string>();
  const markup = Math.round(cfg.markup * 100);
  let added = 0;
  let updated = 0;
  const creates: Prisma.ListingCreateManyInput[] = [];
  const updates: Prisma.PrismaPromise<unknown>[] = [];

  let blocked = 0;
  for (const p of products) {
    if (p.id == null || typeof p.price_cents !== 'number') continue;
    // Never sell stolen accounts or scam tools, even if the supplier lists them
    if (BLOCKED.test(`${p.title ?? ''} ${p.description ?? ''} ${p.provider_category ?? ''}`)) {
      blocked++;
      const old = byPid.get(String(p.id));
      if (old) updates.push(prisma.listing.update({ where: { id: old.id }, data: { active: false, supplierStock: 0 } }));
      continue;
    }
    const pid = String(p.id);
    seen.add(pid);
    const title = String(p.title ?? 'Product').slice(0, 120);
    const description = String(p.description ?? '').slice(0, 1000);
    // NGN prices are already kobo; anything else (USD or not stated) uses the rate
    const cost = p.currency === 'NGN' || p.currency === '₦' ? Math.max(0, Math.round(p.price_cents)) : toKobo(p.price_cents, cfg.rate);
    const stock = p.is_active === false || p.is_out_of_stock ? 0 : Math.max(0, Math.floor(Number(p.stock_value ?? 0)));
    const price = cost + markup;
    const theirCat = p.category_id != null ? theirCats.get(p.category_id) : undefined;
    const old = byPid.get(pid);
    if (!old) {
      creates.push({
        supplier: SUPPLIER,
        supplierProductId: pid,
        supplierCost: cost,
        supplierStock: stock,
        title,
        description,
        price,
        platform: guessPlatform(title, theirCat, p.provider_category),
        categoryId: theirCat ? catByName.get(theirCat.toLowerCase()) ?? null : null,
        active: true,
      });
      added++;
    } else if (old.title !== title || old.description !== description || old.price !== price || old.supplierCost !== cost || old.supplierStock !== stock) {
      updates.push(prisma.listing.update({ where: { id: old.id }, data: { title, description, price, supplierCost: cost, supplierStock: stock } }));
      updated++;
    }
  }
  // Products JosixLog no longer lists: show as sold out
  for (const l of existing) {
    if (!seen.has(l.supplierProductId ?? '') && l.supplierStock !== 0) {
      updates.push(prisma.listing.update({ where: { id: l.id }, data: { supplierStock: 0 } }));
      updated++;
    }
  }
  if (creates.length) await prisma.listing.createMany({ data: creates, skipDuplicates: true });
  const sampleValue = JSON.stringify(samples).slice(0, 20000);
  await prisma.setting.upsert({ where: { key: 'josix-sample' }, create: { key: 'josix-sample', value: sampleValue }, update: { value: sampleValue } });
  for (let i = 0; i < updates.length; i += 100) await prisma.$transaction(updates.slice(i, i + 100));

  await autoCategoriseSupplier();
  await saveJosixConfig({ ...cfg, lastSync: new Date().toISOString(), lastSyncNote: `${products.length} products · ${added} new · ${updated} updated${blocked ? ` · ${blocked} blocked` : ''}` });
  return { ok: true, added, updated, total: products.length };
}

const TEXTING = ['Google Voice', 'TextPlus', 'Text Now', 'TextNow', 'NextPlus', 'Talkatone', 'TextFree', 'Pinger'];

/**
 * Puts uncategorised JosixLog products into your categories:
 * same platform as your own products in a category (e.g. Facebook), a category named after the platform,
 * and texting apps (Google Voice, TextPlus…) into a category with "text" in its name.
 * Products you placed yourself are never moved.
 */
export async function autoCategoriseSupplier() {
  const [cats, own] = await Promise.all([
    prisma.category.findMany({ select: { id: true, name: true } }),
    prisma.listing.findMany({ where: { supplier: null, categoryId: { not: null } }, select: { platform: true, categoryId: true } }),
  ]);
  const map = new Map<string, string>();
  for (const c of cats) map.set(c.name.toLowerCase(), c.id);
  for (const l of own) if (l.platform !== 'Other' && l.categoryId && !map.has(l.platform.toLowerCase())) map.set(l.platform.toLowerCase(), l.categoryId);
  const texting = cats.find((c) => /text/i.test(c.name));
  if (texting) for (const t of TEXTING) if (!map.has(t.toLowerCase())) map.set(t.toLowerCase(), texting.id);
  const byCat = new Map<string, string[]>();
  for (const [platform, id] of map) byCat.set(id, [...(byCat.get(id) ?? []), platform]);
  let moved = 0;
  for (const [id, platforms] of byCat) {
    const r = await prisma.listing.updateMany({
      where: { supplier: { not: null }, categoryId: null, OR: platforms.map((pl) => ({ platform: { equals: pl, mode: 'insensitive' as const } })) },
      data: { categoryId: id },
    });
    moved += r.count;
  }
  return moved;
}

// ── Delivery ─────────────────────────────────────────

/** Pulls login lines ("user:pass") out of whatever shape the supplier returns. */
export function extractLogins(body: unknown): string[] {
  const out: string[] = [];
  const KEYS = ['accounts', 'credentials', 'logs', 'items', 'details', 'delivery', 'delivered', 'data', 'order', 'logins', 'content'];
  const visit = (v: unknown, depth: number) => {
    if (depth > 4 || v == null) return;
    if (typeof v === 'string') {
      for (const line of v.split(/\r?\n/)) if (/\S+[:|]\S+/.test(line.trim())) out.push(line.trim());
      return;
    }
    if (Array.isArray(v)) {
      for (const x of v) visit(x, depth + 1);
      return;
    }
    if (typeof v === 'object') {
      const o = v as Record<string, unknown>;
      const login = o.login ?? o.username ?? o.email ?? o.user;
      const password = o.password ?? o.pass;
      if (typeof login === 'string' && typeof password === 'string') {
        const extra = [o.two_fa, o['2fa'], o.recovery_email, o.cookies, o.notes].filter((x) => typeof x === 'string' && x).join(' | ');
        out.push(`${login}:${password}${extra ? `:${extra}` : ''}`);
        return;
      }
      for (const k of KEYS) if (k in o) visit(o[k], depth + 1);
    }
  };
  visit(body, 0);
  return [...new Set(out)];
}

/** Turns login lines into delivered orders the customer sees in My orders. */
export async function deliverSupplierOrder(soId: string, lines: string[]): Promise<{ ok: true; delivered: number } | { ok: false; error: string }> {
  const so = await prisma.supplierOrder.findUnique({ where: { id: soId } });
  if (!so) return { ok: false, error: 'Order not found.' };
  if (so.status === 'DELIVERED' || so.status === 'REFUNDED') return { ok: false, error: 'This order is already finished.' };
  const clean = lines.map((l) => l.trim()).filter(Boolean).slice(0, so.quantity);
  if (!clean.length) return { ok: false, error: 'No logins found. Paste one per line, like login:password.' };

  try {
  await prisma.$transaction(async (tx) => {
    const claim = await tx.supplierOrder.updateMany({ where: { id: soId, status: { in: ['PENDING', 'AWAITING_LOGINS'] } }, data: { status: 'DELIVERED' } });
    if (claim.count !== 1) throw new Error('This order was just finished.');
    for (const line of clean) {
      const sep = line.includes('|') ? '|' : line.includes('\t') ? '\t' : ':';
      const [login, password = '', ...rest] = line.split(sep);
      const cred = await tx.credential.create({
        data: { listingId: so.listingId, login: (login ?? line).trim().slice(0, 300), status: 'SOLD', secretEnc: encryptSecret({ password: password.trim(), notes: rest.join(sep).trim().slice(0, 2000) }) },
      });
      await tx.order.create({ data: { userId: so.userId, listingId: so.listingId, credentialId: cred.id, amount: so.unitPrice, supplierOrderRef: so.id } });
    }
    // Fewer logins than bought: refund the rest
    const missing = so.quantity - clean.length;
    if (missing > 0) {
      const back = missing * so.unitPrice;
      await tx.user.update({ where: { id: so.userId }, data: { balance: { increment: back } } });
      await tx.transaction.create({ data: { userId: so.userId, type: 'REFUND', amount: back, description: `Refund: ${missing} item${missing === 1 ? '' : 's'} not delivered` } });
      await tx.supplierOrder.update({ where: { id: soId }, data: { note: `${missing} refunded (not delivered)` } });
    }
  });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not deliver.' };
  }
  await notifyPurchase(soId, 'purchase.delivered');
  const title = (await prisma.listing.findUnique({ where: { id: so.listingId }, select: { title: true } }))?.title ?? 'order';
  await notifyUser(so.userId, { title: '📦 Your order is ready', body: `${clean.length} × ${title.slice(0, 60)} delivered. Tap to see your login.`, url: '/dashboard/orders', tag: `so-${soId}` });
  return { ok: true, delivered: clean.length };
}

export async function refundSupplierOrder(soId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const so = await tx.supplierOrder.findUnique({ where: { id: soId }, include: { listing: { select: { title: true } } } });
    if (!so) return false;
    const claim = await tx.supplierOrder.updateMany({ where: { id: soId, status: { in: ['PENDING', 'AWAITING_LOGINS'] } }, data: { status: 'REFUNDED', note: reason.slice(0, 300) } });
    if (claim.count !== 1) return false;
    const amount = so.unitPrice * so.quantity;
    await tx.user.update({ where: { id: so.userId }, data: { balance: { increment: amount } } });
    await tx.transaction.create({ data: { userId: so.userId, type: 'REFUND', amount, description: `Refund: ${so.listing.title}` } });
    return true;
  }).then(async (done) => {
    if (done) {
      await notifyPurchase(soId, 'purchase.refunded');
      const so = await prisma.supplierOrder.findUnique({ where: { id: soId }, select: { userId: true, unitPrice: true, quantity: true } });
      if (so) await notifyUser(so.userId, { title: '💸 Refund sent', body: `${formatNaira(so.unitPrice * so.quantity)} is back in your wallet. The supplier couldn’t deliver this order.`, url: '/dashboard/wallet', tag: `so-${soId}` });
    }
    return done;
  });
}

/** Webhook to the buyer's site (reseller API users) when a supplier purchase is delivered or refunded. */
async function notifyPurchase(soId: string, event: 'purchase.delivered' | 'purchase.refunded') {
  const so = await prisma.supplierOrder.findUnique({ where: { id: soId }, select: { userId: true } });
  if (!so) return;
  const { purchasePayload } = await import('./api');
  const data = await purchasePayload(soId);
  if (data) await sendWebhook(so.userId, event, data);
}

/** Asks JosixLog about an order and delivers it if the logins are available. */
export async function checkSupplierOrder(soId: string): Promise<string> {
  const [cfg, so] = await Promise.all([getJosixConfig(), prisma.supplierOrder.findUnique({ where: { id: soId } })]);
  if (!so || !so.supplierOrderId) return 'No JosixLog order number yet.';
  if (so.status !== 'PENDING' && so.status !== 'AWAITING_LOGINS') return 'Already finished.';
  const r = await call(cfg.apiKey, 'GET', `/orders/${encodeURIComponent(so.supplierOrderId)}`);
  const body = r.ok ? r.body : null;
  const status = String((body?.data as Record<string, unknown> | undefined)?.status ?? body?.status ?? '');
  if (status === 'failed') {
    await refundSupplierOrder(so.id, 'JosixLog could not fulfil the order');
    return 'JosixLog says the order failed. The customer was refunded.';
  }
  const logins = body ? extractLogins(body) : [];
  if (logins.length) {
    const d = await deliverSupplierOrder(so.id, logins);
    return d.ok ? `Delivered ${d.delivered} login${d.delivered === 1 ? '' : 's'} to the customer.` : d.error;
  }
  if (status === 'completed') {
    await prisma.supplierOrder.update({ where: { id: so.id }, data: { status: 'AWAITING_LOGINS' } });
    return 'JosixLog finished the order but didn’t send the logins through the API. Copy them from your JosixLog dashboard and paste them here.';
  }
  return 'Still processing at JosixLog. Check again in a minute.';
}

// ── Buying ───────────────────────────────────────────

export type SupplierBuyResult = { ok: true; id: string; delivered: boolean } | { ok: false; error: 'funds' | 'stock' | 'gone' | 'invalid' | 'supplier' | 'duplicate' };

/** Customer buys a supplier product: wallet is charged, we order from JosixLog, logins are delivered (or refunded on failure). */
export async function buyFromSupplier(userId: string, listingId: string, quantity: number, opts: { reference?: string; source?: 'web' | 'api' } = {}): Promise<SupplierBuyResult> {
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty < 1 || qty > 50) return { ok: false, error: 'invalid' };
  const cfg = await getJosixConfig();
  if (!cfg.apiKey || !cfg.enabled) return { ok: false, error: 'gone' };
  const listing = await prisma.listing.findFirst({ where: { id: listingId, active: true, supplier: SUPPLIER } });
  if (!listing || !listing.supplierProductId) return { ok: false, error: 'gone' };
  if (listing.supplierStock < qty) return { ok: false, error: 'stock' };

  const total = listing.price * qty;
  // 1. Charge the wallet and record the order (one transaction)
  let so;
  try {
    so = await prisma.$transaction(async (tx) => {
      const debit = await tx.user.updateMany({ where: { id: userId, balance: { gte: total } }, data: { balance: { decrement: total } } });
      if (debit.count !== 1) return null;
      await tx.transaction.create({
        data: {
          userId,
          type: 'PURCHASE',
          amount: -total,
          description: `Bought ${qty} × ${listing.title}${opts.source === 'api' ? ' (API)' : ''}`,
          // The same API reference can't be charged twice
          reference: opts.reference ? `API-${userId}-${opts.reference}` : undefined,
        },
      });
      return tx.supplierOrder.create({
        data: { userId, listingId, supplier: SUPPLIER, quantity: qty, unitPrice: listing.price, unitCost: listing.supplierCost ?? 0, source: opts.source ?? 'web' },
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { ok: false, error: 'duplicate' };
    throw e;
  }
  if (!so) return { ok: false, error: 'funds' };

  // 2. Order from JosixLog (the idempotency key stops double orders if this is ever retried)
  const r = await call(cfg.apiKey, 'POST', '/orders', { product_id: Number(listing.supplierProductId) || listing.supplierProductId, quantity: qty, metadata: { ref: so.id } }, so.id);
  if (!r.ok && !r.network && r.status < 500) {
    // JosixLog refused (out of stock, low balance…): give the customer their money back straight away
    await refundSupplierOrder(so.id, `JosixLog: ${msg(r)}`);
    if (/stock/i.test(msg(r))) await prisma.listing.update({ where: { id: listingId }, data: { supplierStock: 0 } });
    return { ok: false, error: /stock/i.test(msg(r)) ? 'stock' : 'supplier' };
  }
  if (!r.ok) {
    // Unknown result (timeout / their server error): keep it pending for the admin to check
    await prisma.supplierOrder.update({ where: { id: so.id }, data: { note: 'No reply from JosixLog. Check it in Admin → Supplier.' } });
    return { ok: true, id: so.id, delivered: false };
  }

  const data = (r.body?.data ?? r.body ?? {}) as Record<string, unknown>;
  const supplierOrderId = String(data.id ?? r.body?.id ?? '');
  await prisma.supplierOrder.update({ where: { id: so.id }, data: { supplierOrderId: supplierOrderId || null } });
  await prisma.listing.update({ where: { id: listingId }, data: { supplierStock: { decrement: Math.min(qty, listing.supplierStock) } } });

  const logins = extractLogins(r.body);
  if (logins.length) {
    await deliverSupplierOrder(so.id, logins);
    return { ok: true, id: so.id, delivered: true };
  }
  // Not delivered in the reply: check once more after a short wait
  await new Promise((res) => setTimeout(res, 2500));
  await checkSupplierOrder(so.id).catch(() => '');
  const after = await prisma.supplierOrder.findUnique({ where: { id: so.id }, select: { status: true } });
  return { ok: true, id: so.id, delivered: after?.status === 'DELIVERED' };
}

/** Checks a webhook really came from JosixLog (HMAC-SHA256 of the raw body). */
export function validJosixSignature(raw: string, signature: string, secret: string) {
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Pending supplier orders: ask JosixLog again (used by the daily job and the admin page). */
export async function checkPendingSupplierOrders(limit = 20) {
  const pending = await prisma.supplierOrder.findMany({ where: { status: 'PENDING', supplierOrderId: { not: null } }, orderBy: { createdAt: 'asc' }, take: limit, select: { id: true } });
  for (const p of pending) await checkSupplierOrder(p.id).catch(() => '');
  return pending.length;
}
