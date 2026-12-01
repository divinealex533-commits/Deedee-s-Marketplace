/**
 * Products that can't be shown on seller shop pages: fraud and abuse tools
 * (fake receipts or alerts, fake video calls, "undress" apps, scam "updates", spam bombing).
 * These are also banned by Paystack, so selling them puts the payment account at risk.
 */
const PROHIBITED =
  /fake\s*(payment|receipt|alert|bank|balance|video\s*call|id\b|screenshot)|receipt\s*generator|cloth(es|ing)?\s*remov|undress|nudif|deep\s*nude|\bbomb(ing)?\b|online\s*banking|bank\s*logs?|hook-?\s*up|\b(truck|apartment|tattoo|dating|military|romance|inheritance|gift\s*card|crypto|investment|ads)\s+(full\s+)?update|full\s+update|carding|\bcvv\b|fullz|stealer|phish|spoof|sim\s*swap|hack(ed)?\b|cracked/i;

export function isProhibitedListing(l: { title: string; description?: string | null; platform?: string | null }) {
  return PROHIBITED.test(`${l.title} ${l.platform ?? ''} ${l.description ?? ''}`);
}
