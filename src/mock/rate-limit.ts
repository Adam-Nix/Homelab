import { tooMany } from '~/rules/problems';
import { store } from './store';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

/** A sliding window. Throws 429 once `limit` attempts fall inside it. */
export function attempt(key: string, limit: number, windowMs: number): void {
  const { attempts } = store();
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((at) => at > now - windowMs);
  if (recent.length >= limit) {
    attempts.set(key, recent);
    throw tooMany(Math.max(1, Math.ceil(((recent[0] ?? now) + windowMs - now) / 1000)));
  }
  recent.push(now);
  attempts.set(key, recent);
}
