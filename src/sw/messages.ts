/** Everything that arrives from outside the worker, read carefully. */
import type { NotificationKind } from '~/api/contract/account';

export type PageMessage = { type: 'skip-waiting' } | { type: 'check-account' } | { type: 'take-shared-text' };

const types = ['skip-waiting', 'check-account', 'take-shared-text'] as const;

export function readPageMessage(data: unknown): PageMessage | null {
  if (typeof data !== 'object' || data === null || !('type' in data)) return null;
  const type = types.find((one) => one === data.type);
  return type ? { type } : null;
}

/** A path on this site, or null. Anything that could lead elsewhere is refused. */
export function sameOriginPath(value: unknown, origin: string): string | null {
  // Backslashes and control characters are read as slashes, or dropped, by URL parsers.
  if (typeof value !== 'string' || !/^\/(?!\/)[^\\\p{Cc}]*$/u.test(value)) return null;
  const url = new URL(value, origin);
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : null;
}

/**
 * Fixed wording for each kind the contract knows. A push passes through other
 * companies' servers, so it carries no names and nothing anyone wrote.
 */
const notices: Record<NotificationKind, string> = {
  copied: 'Someone copied an app from your rack.',
  followed: 'Someone followed you.',
  'invite-used': 'Someone joined with your invite.',
};

export interface Notice {
  kind: NotificationKind;
  body: string;
  path: string;
}

/** Reads a push message of the shape `{ "kind": "followed", "url": "/notifications" }`. */
export function readPush(text: string | undefined, origin: string): Notice | null {
  let data: unknown;
  try {
    data = JSON.parse(text ?? '');
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || !('kind' in data)) return null;
  const { kind } = data;
  if (typeof kind !== 'string' || !Object.hasOwn(notices, kind)) return null;
  const known = kind as NotificationKind; // Checked against the table's own keys just above.
  const path = sameOriginPath('url' in data ? data.url : null, origin) ?? '/notifications';
  return { kind: known, body: notices[known], path };
}
