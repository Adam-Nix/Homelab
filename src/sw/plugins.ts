/** The rules every kept answer goes through, as a Workbox plugin. */
import type { WorkboxPlugin } from 'workbox-core/types.js';
import { currentEpoch } from './account';
import { savedAtHeader, storedAtHeader } from './names';
import { isGone, isStorable, isUnreachable } from './policy';
import { discard, saved, stamp, trim } from './store';

export interface Keeping {
  max: number;
  /** Says so on an answer that comes from the saved copy. */
  label?: boolean;
  /** Writes into a page that it is the saved copy, for the page to say so. */
  mark?: boolean;
  /** Reads a fresh answer before it is kept. Gives the epoch it moved to, if it was believed. */
  observe?: (response: Response, startedIn: number) => Promise<number | null>;
  /** The service says this is no longer to be seen. */
  gone?: (request: Request) => Promise<void>;
  /** May veto an address that should not be kept. */
  allow?: (request: Request) => boolean;
  kept?: (request: Request, startedIn: number) => Promise<void>;
  key?: (address: string) => string;
}

const matching = { ignoreVary: true };

export function keeping(cacheName: string, options: Keeping): WorkboxPlugin {
  const { max, label, mark, observe, gone, allow, kept, key } = options;
  return {
    handlerWillStart: ({ state }) => {
      if (state) state.epoch = currentEpoch();
      return Promise.resolve();
    },
    ...(key ? { cacheKeyWillBeUsed: ({ request }) => Promise.resolve(key(request.url)) } : {}),
    // Nothing here may fail the request: the network's own answer is what the page gets.
    fetchDidSucceed: async ({ request, response, state }) => {
      if (observe && state) {
        // An answer that changed the account is itself the first of the new one.
        const epoch = await observe(response.clone(), state.epoch as number).catch(() => null);
        if (epoch !== null) state.epoch = epoch;
      }
      const address = key ? key(request.url) : request.url;
      if (isGone(response.status)) {
        await discard(cacheName, address);
        await gone?.(request).catch(() => undefined);
      }
      // Thrown only when there is something better to show.
      if (isUnreachable(response.status) && (await saved(cacheName, address))) {
        throw new Error('The service is not answering.');
      }
      return response;
    },
    cacheWillUpdate: async ({ request, response, state }) => {
      const wanted = isStorable(response) && state?.epoch === currentEpoch();
      if (!wanted || !(allow?.(request) ?? true)) return null;
      // Read to its end first. One that breaks off half-way is no answer, and the copy there was stays.
      const whole = await stamp(response).catch(() => null);
      if (!whole || state.epoch !== currentEpoch()) return null;
      // Then out with the old one: if the new one cannot be written, it must not stay.
      await discard(cacheName, key ? key(request.url) : request);
      return whole;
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
    cachedResponseWillBeUsed: async ({ cachedResponse }) => {
      const storedAt = cachedResponse?.headers.get(storedAtHeader);
      if (!(label || mark) || !cachedResponse || !storedAt) return cachedResponse;
      const headers = new Headers(cachedResponse.headers);
      if (label) headers.set(savedAtHeader, storedAt);
      let body: BodyInit | null = cachedResponse.body;
      if (mark) {
        const meta = `<meta name="saved-at" content="${storedAt}">`;
        body = (await cachedResponse.text()).replace('</head>', `${meta}</head>`);
        headers.delete('Content-Length');
      }
      return new Response(body, { status: cachedResponse.status, headers });
    },
  };
}
