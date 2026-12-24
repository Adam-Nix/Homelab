/** The rules every kept answer goes through, as a Workbox plugin. */
import type { WorkboxPlugin } from 'workbox-core/types.js';
import { currentEpoch } from './account';
import { savedAtHeader, storedAtHeader } from './names';
import { isGone, isStorable, isUnreachable } from './policy';
import { stamp, trim } from './store';

export interface Keeping {
  max: number;
  /** Says so on an answer that comes from the saved copy. */
  label?: boolean;
  /** Reads a fresh answer before it is kept. */
  observe?: (response: Response, startedIn: number) => Promise<void>;
  /** May veto an address that should not be kept. */
  allow?: (request: Request) => boolean;
  kept?: (request: Request, startedIn: number) => Promise<void>;
  key?: (address: string) => string;
}

const matching = { ignoreVary: true };

export function keeping(cacheName: string, options: Keeping): WorkboxPlugin {
  const { max, label, observe, allow, kept, key } = options;
  return {
    handlerWillStart: ({ state }) => {
      if (state) state.epoch = currentEpoch();
      return Promise.resolve();
    },
    ...(key ? { cacheKeyWillBeUsed: ({ request }) => Promise.resolve(key(request.url)) } : {}),
    fetchDidSucceed: async ({ request, response, state }) => {
      if (observe && state) {
        await observe(response.clone(), state.epoch as number);
        // An answer that changed the account is itself the first of the new one.
        if (response.ok) state.epoch = currentEpoch();
      }
      const cache = await caches.open(cacheName);
      const address = key ? key(request.url) : request.url;
      if (isGone(response.status)) await cache.delete(address, matching);
      // Thrown only when there is something better to show.
      if (isUnreachable(response.status) && (await cache.match(address, matching))) {
        throw new Error('The service is not answering.');
      }
      return response;
    },
    cacheWillUpdate: async ({ request, response, state }) => {
      const wanted = isStorable(response) && state?.epoch === currentEpoch();
      return wanted && (allow?.(request) ?? true) ? stamp(response) : null;
    },
    cacheDidUpdate: async ({ request, state }) => {
      const cache = await caches.open(cacheName);
      // The account can change between the check above and the write. Undo it if so.
      if (state?.epoch !== currentEpoch()) {
        await cache.delete(request, matching);
        return;
      }
      await trim(cache, max);
      await kept?.(request, state.epoch as number);
    },
    cachedResponseWillBeUsed: ({ cachedResponse }) => {
      const storedAt = cachedResponse?.headers.get(storedAtHeader);
      if (!label || !cachedResponse || !storedAt) return Promise.resolve(cachedResponse);
      const headers = new Headers(cachedResponse.headers);
      headers.set(savedAtHeader, storedAt);
      return Promise.resolve(new Response(cachedResponse.body, { status: cachedResponse.status, headers }));
    },
  };
}
