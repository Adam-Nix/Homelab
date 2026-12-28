/**
 * The pages that are worth having whole without a connection, and the answers
 * each one asks for. A page reached by a link loads only its answers, and one
 * opened at its address arrives only as a page, so the worker fetches the other.
 */
const rack = ['/v1/me/rack'];

export const signedIn: Partial<Record<string, readonly string[]>> = {
  '/my-homelab': rack,
  '/my-homelab/add': rack,
  '/my-homelab/import': rack,
  '/my-homelab/preview': rack,
  '/want-to-try': ['/v1/me/wants'],
  '/roundup': ['/v1/me/roundup', '/v1/me/following', '/v1/me/rack', '/v1/me/hidden'],
  '/notifications': ['/v1/me/notifications'],
  '/settings': ['/v1/me/settings', '/v1/me/hidden', '/v1/me/rack'],
  '/invite': ['/v1/me/invite'],
};

export interface Whole {
  /** A rack page is kept apart, and only so many of them. */
  handle: string | null;
  data: readonly string[];
}

export function wholeOf(pathname: string): Whole | null {
  const path = pathname.replace(/(?<=.)\/$/, '');
  const handle = /^\/@([^/]+)$/.exec(path)?.[1];
  if (handle) return { handle, data: [`/v1/racks/${handle}`] };
  const data = signedIn[path];
  return data ? { handle: null, data } : null;
}
