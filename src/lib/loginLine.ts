import type { Secret } from './crypto';

/** One delivered login as a single line, like login:password:extra (extra notes on new lines stay below). */
export function loginLine(login: string, s: Secret): string {
  const notes = (s.notes ?? '').trim();
  const head = [login, s.password].filter((x) => x !== '').join(':');
  if (!notes) return head;
  return notes.includes('\n') ? `${head}\n${notes}` : `${head}:${notes}`;
}
