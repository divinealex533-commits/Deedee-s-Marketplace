import crypto from 'node:crypto';
import { prisma } from './db';
import { encrypt, decrypt } from './crypto';
import { naira } from './format';
import { site } from './site';

/**
 * Phone notifications (Web Push), with no extra packages:
 * - VAPID keys are made once and kept in Settings (private key encrypted).
 * - Messages are encrypted for each phone (RFC 8291, aes128gcm) and signed (RFC 8292).
 * Sending never throws: a failed notification must never break a sale or a payment.
 */

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

const b64u = (buf: Buffer) => buf.toString('base64url');
const fromB64u = (s: string) => Buffer.from(s, 'base64url');

type Vapid = { publicKey: string; privateKey: crypto.KeyObject };
let cached: Vapid | null = null;

/** The site's VAPID key pair (made on first use). */
export async function getVapid(): Promise<Vapid> {
  if (cached) return cached;
  let row = await prisma.setting.findUnique({ where: { key: 'vapid' } });
  if (!row) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pub = publicKey.export({ format: 'jwk' });
    const raw = Buffer.concat([Buffer.from([4]), fromB64u(pub.x!), fromB64u(pub.y!)]);
    const value = JSON.stringify({ publicKey: b64u(raw), privateJwk: encrypt(JSON.stringify(privateKey.export({ format: 'jwk' }))) });
    try {
      row = await prisma.setting.create({ data: { key: 'vapid', value } });
    } catch {
      row = await prisma.setting.findUnique({ where: { key: 'vapid' } }); // made by another request at the same time
    }
  }
  const v = JSON.parse(row!.value) as { publicKey: string; privateJwk: string };
  cached = { publicKey: v.publicKey, privateKey: crypto.createPrivateKey({ key: JSON.parse(decrypt(v.privateJwk)), format: 'jwk' }) };
  return cached;
}

function vapidHeader(endpoint: string, v: Vapid) {
  const aud = new URL(endpoint).origin;
  const header = b64u(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = b64u(Buffer.from(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: `mailto:${site.email}` })));
  const sig = crypto.sign('sha256', Buffer.from(`${header}.${payload}`), { key: v.privateKey, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${payload}.${b64u(sig)}, k=${v.publicKey}`;
}

/** Encrypts a message for one phone (RFC 8291). */
function encryptFor(p256dh: string, auth: string, data: Buffer) {
  const uaPublic = fromB64u(p256dh);
  const authSecret = fromB64u(auth);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, authSecret, keyInfo, 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([data, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

async function sendOne(sub: Sub, msg: PushMessage, v: Vapid) {
  const payload = Buffer.from(JSON.stringify({ title: msg.title, body: msg.body, url: msg.url ?? '/', tag: msg.tag }));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: vapidHeader(sub.endpoint, v),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high',
      },
      body: encryptFor(sub.p256dh, sub.auth, payload),
      signal: ctrl.signal,
    });
    if (res.status === 404 || res.status === 410) {
      // The phone turned notifications off or the app was removed
      await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => null);
      return false;
    }
    if (res.ok) await prisma.pushSubscription.update({ where: { id: sub.id }, data: { lastUsedAt: new Date() } }).catch(() => null);
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Sends to every phone of these users. Returns how many phones got it. */
export async function pushToUsers(userIds: string[], msg: PushMessage) {
  try {
    if (!userIds.length) return 0;
    const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } }, select: { id: true, endpoint: true, p256dh: true, auth: true } });
    if (!subs.length) return 0;
    const v = await getVapid();
    const results = await Promise.all(subs.map((s) => sendOne(s, msg, v)));
    return results.filter(Boolean).length;
  } catch {
    return 0;
  }
}

/** Sends to every admin's phones. */
export async function pushToAdmins(msg: PushMessage) {
  try {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    return pushToUsers(admins.map((a) => a.id), msg);
  } catch {
    return 0;
  }
}

/**
 * Tells sellers about their new sales ("💰 New sale: Instagram 2019, ₦5,500").
 * Each sale is claimed before sending, so it's only ever announced once.
 */
export async function notifyNewSales() {
  try {
    const fresh = await prisma.sellerEarning.findMany({
      where: { notifiedAt: null, createdAt: { gte: new Date(Date.now() - 6 * 3600_000) } },
      select: { id: true, sellerId: true, gross: true, amount: true, listing: { select: { title: true, platform: true } } },
      take: 100,
    });
    for (const e of fresh) {
      const claim = await prisma.sellerEarning.updateMany({ where: { id: e.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
      if (claim.count !== 1) continue;
      const what = e.listing.platform && !e.listing.title.toLowerCase().includes(e.listing.platform.toLowerCase()) ? `${e.listing.platform} – ${e.listing.title}` : e.listing.title;
      await pushToUsers([e.sellerId], {
        title: `💰 New sale: ${naira(e.gross)}`,
        body: `${what.slice(0, 80)}. You earn ${naira(e.amount)}.`,
        url: '/dashboard/seller/customers',
        tag: `sale-${e.id}`,
      });
    }
  } catch {
    /* never break a sale */
  }
}

/** Runs a notification after the response is sent (falls back to running it now). */
export async function later(task: () => Promise<unknown>) {
  try {
    const { after } = await import('next/server');
    after(() => task().catch(() => null));
  } catch {
    await task().catch(() => null);
  }
}

// ── Customer alerts ──────────────────────────────────

/** Sends one person a notification after the response (never blocks or breaks the action). */
export async function notifyUser(userId: string, msg: PushMessage) {
  await later(() => pushToUsers([userId], msg));
}

/** Where a checkout lives: inside a seller's shop website, or the main dashboard. */
export function checkoutPath(c: { id: string; shopSlug: string | null }) {
  return c.shopSlug ? `/shop/${c.shopSlug}/checkout/${c.id}` : `/dashboard/checkout/${c.id}`;
}

const REMIND_AFTER_MIN = 15; // the order has waited at least this long
const REMIND_LEFT_MIN = 5; // and there's still time to pay
let lastReminderRun = 0;

/**
 * "⏰ Your order is waiting": nudges customers who started a checkout but haven't paid,
 * once per checkout, while there's still time before the items go back to stock.
 * Runs at most once a minute per server, whenever the site gets visitors (and in the daily job).
 */
export async function sendCheckoutReminders(force = false) {
  if (!force && Date.now() - lastReminderRun < 60_000) return 0;
  lastReminderRun = Date.now();
  try {
    const now = Date.now();
    const due = await prisma.checkout.findMany({
      where: {
        status: 'AWAITING_PAYMENT',
        reminderSentAt: null,
        createdAt: { lte: new Date(now - REMIND_AFTER_MIN * 60_000) },
        expiresAt: { gt: new Date(now + REMIND_LEFT_MIN * 60_000) },
      },
      select: { id: true, userId: true, amount: true, quantity: true, expiresAt: true, shopSlug: true, listing: { select: { title: true } } },
      take: 50,
    });
    let sent = 0;
    for (const c of due) {
      const claim = await prisma.checkout.updateMany({ where: { id: c.id, status: 'AWAITING_PAYMENT', reminderSentAt: null }, data: { reminderSentAt: new Date() } });
      if (claim.count !== 1) continue;
      const mins = Math.max(1, Math.round((c.expiresAt.getTime() - now) / 60_000));
      sent += await pushToUsers([c.userId], {
        title: '⏰ Your order is waiting',
        body: `Pay ${naira(c.amount)} for ${c.quantity > 1 ? `${c.quantity} × ` : ''}${c.listing.title.slice(0, 60)} in the next ${mins} minutes, before it goes back to stock.`,
        url: checkoutPath(c),
        tag: `remind-${c.id}`,
      });
    }
    return sent;
  } catch {
    return 0;
  }
}

/** Call from pages people visit a lot: sends any due reminders after the page is sent. */
export async function tickReminders() {
  if (Date.now() - lastReminderRun < 60_000) return;
  await later(() => sendCheckoutReminders());
}
