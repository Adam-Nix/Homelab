/** Writing and reading saved copies. A full or broken store must never stop a request. */
import { storedAtHeader } from './names';

const matching = { ignoreVary: true };

/**
 * The token that guards changes has no business on disk. A page fetches a new
 * one when the service refuses the empty one. It sits in a session answer as
 * JSON, and in a page as escaped text in the data it starts from.
 */
export function withoutToken(body: string) {
  return body.replace(/("csrfToken":)"[^"]*"/g, '$1""').replace(/(\\"csrfToken\\",\\")[^"\\]+/g, '$1');
}

/** A copy that is safe to keep and remembers when it was stored. */
export async function stamp(response: Response) {
  const headers = new Headers(response.headers);
  headers.set(storedAtHeader, new Date().toISOString());
  return new Response(withoutToken(await response.text()), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Removes an entry, if the store will let us. */
export async function discard(cacheName: string, key: RequestInfo) {
  try {
    await (await caches.open(cacheName)).delete(key, matching);
  } catch {
    // Nothing to be done, and the request goes on regardless.
  }
}

/**
 * Keeps a copy. When it cannot be written the older one goes too, as it is out of date now. When the
 * answer itself breaks off half-way, nothing changes.
 */
export async function keep(cacheName: string, key: RequestInfo, response: Response) {
  const whole = await stamp(response).catch(() => null);
  if (!whole) return;
  try {
    await (await caches.open(cacheName)).put(key, whole);
  } catch {
    await discard(cacheName, key);
  }
}

/** The saved copy, or nothing when there is none or the store cannot be read. */
export async function saved(cacheName: string, key: RequestInfo) {
  try {
    return await (await caches.open(cacheName)).match(key, matching);
  } catch {
    return undefined;
  }
}

/** Removes every entry whose address passes the test. */
export async function discardWhere(cacheName: string, test: (url: URL) => boolean) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.filter((key) => test(new URL(key.url))).map((key) => cache.delete(key)));
}

/**
 * Keeps a cache to its newest entries, oldest written first. Done here rather
 * than with an expiry database, which would keep a list of visited addresses
 * that signing out does not reach.
 */
export async function trim(cache: Cache, max: number) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)));
}
