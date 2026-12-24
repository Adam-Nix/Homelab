/** Writing and reading saved copies. */
import { storedAtHeader } from './names';

/** A copy that remembers when it was stored. */
export async function stamp(response: Response) {
  const headers = new Headers(response.headers);
  headers.set(storedAtHeader, new Date().toISOString());
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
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
