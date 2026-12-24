/** What the service worker has kept on this device, read for the offline page. */
import type { Rack } from '~/api/contract/racks';
import { accountKey, cacheNames, storedAtHeader } from '~/sw/names';

export interface SavedRack {
  handle: string;
  name: string;
  apps: number;
  savedAt: string | null;
}

export interface Saved {
  /** Your own handle, when someone is signed in here. */
  own: string | null;
  /** Newest first, without your own. */
  racks: SavedRack[];
}

async function read(response: Response | undefined): Promise<SavedRack | null> {
  if (!response) return null;
  // Checked by hand: the contract's schemas are too big to load for a list of names.
  const rack = (await response
    .clone()
    .json()
    .catch(() => null)) as Partial<Rack> | null;
  const { owner, items, viewer } = rack ?? {};
  if (!owner?.handle || !owner.displayName || !Array.isArray(items) || viewer?.isOwner) return null;
  return {
    handle: owner.handle,
    name: owner.displayName,
    apps: items.length,
    savedAt: response.headers.get(storedAtHeader),
  };
}

export async function readSaved(): Promise<Saved> {
  if (!('caches' in window)) return { own: null, racks: [] };
  const account = await (await caches.open(cacheNames.account)).match(accountKey);
  const { handle } = ((await account?.json()) ?? {}) as { handle?: string | null }; // Written by the worker.
  const cache = await caches.open(cacheNames.racks);
  const responses = await Promise.all((await cache.keys()).map((key) => cache.match(key)));
  const racks = await Promise.all(responses.map(read));
  return { own: handle ?? null, racks: racks.filter((rack) => rack !== null).reverse() };
}
