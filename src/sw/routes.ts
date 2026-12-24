/** Which requests the worker answers, and from where. */
import { ExpirationPlugin } from 'workbox-expiration';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst, StaleWhileRevalidate, type Strategy } from 'workbox-strategies';
import { appConfig } from '~/app.config';
import { currentEpoch, forgetAccount, handleIn, noteAccount, readAccount } from './account';
import { cacheNames } from './names';
import { type Kind, classify, hasSecret, isStorable, pageKey } from './policy';
import { endPushSubscription } from './push';
import { stamp, trim } from './store';
import { keeping } from './plugins';

declare const self: ServiceWorkerGlobalScope;
declare const SW_VERSION: string;

export const shellCache = `${cacheNames.shellPrefix}${SW_VERSION}`;

const networkTimeoutSeconds = 4;
const matchOptions = { ignoreVary: true };
const { offlineRacks } = appConfig;
const limits = { data: 60, pages: 30 };

/** Fetches something on the worker's own account and keeps it, under the same rules. */
async function fetchAndKeep(path: string, cacheName: string, max: number, startedIn: number) {
  const cache = await caches.open(cacheName);
  if (await cache.match(path, matchOptions)) return;
  const response = await fetch(path, { credentials: 'same-origin' });
  // A redirect means it is not the page that was asked for.
  if (!isStorable(response) || response.redirected || startedIn !== currentEpoch()) return;
  await cache.put(path, await stamp(response));
  if (startedIn !== currentEpoch()) await cache.delete(path, matchOptions);
  else await trim(cache, max);
}

/** Your own rack is worth having offline before you first open it that way. */
async function warmOwnRack() {
  const startedIn = currentEpoch();
  await Promise.all([
    fetchAndKeep('/v1/me/rack', cacheNames.data, limits.data, startedIn),
    fetchAndKeep('/my-rack', cacheNames.pages, limits.pages, startedIn),
  ]);
}

/** Believes an answer about who is signed in only if nothing changed since it was asked for. */
async function observeAccount(response: Response, startedIn: number) {
  if (!response.ok || startedIn !== currentEpoch()) return;
  const handle = handleIn(await response.json().catch(() => null));
  if (handle !== undefined) await noteAccount(handle, endPushSubscription);
}

/** Asks the service who is signed in. Offline, the last answer stands. */
export async function checkAccount() {
  const startedIn = currentEpoch();
  const response = await fetch('/v1/session', { credentials: 'same-origin', cache: 'no-store' });
  await observeAccount(response.clone(), startedIn);
  if (!response.ok) return;
  const handle = handleIn(await response.clone().json());
  const cache = await caches.open(cacheNames.data);
  // Kept from here too, for pages that arrived with the session already in them.
  if (handle !== undefined) await cache.put('/v1/session', await stamp(response));
  if (handle) await warmOwnRack();
}

const offlinePage = async (): Promise<Response> =>
  (await caches.match('/offline', { cacheName: shellCache, ignoreSearch: true })) ?? Response.error();

/**
 * The offline page has to be opened at its own address: served under another,
 * the page would not match the address bar.
 */
function toOffline(address: string) {
  const url = new URL(address);
  const target = new URL('/offline', self.location.origin);
  if (!hasSecret(url)) target.searchParams.set('from', `${url.pathname}${url.search}`);
  return Response.redirect(target.href, 302);
}

function networkFirst(cacheName: string, options: Parameters<typeof keeping>[1]) {
  return new NetworkFirst({
    cacheName,
    networkTimeoutSeconds,
    matchOptions,
    plugins: [keeping(cacheName, options)],
  });
}

function pageStrategy(cacheName: string, max: number, extra: Partial<Parameters<typeof keeping>[1]> = {}) {
  const strategy = networkFirst(cacheName, { max, key: pageKey, ...extra });
  return (options: { event: ExtendableEvent; request: Request }) =>
    strategy.handle(options).catch(() => toOffline(options.request.url));
}

/** A rack page arrives complete, so its data is fetched as well for the offline list. */
function keepRackData(request: Request, startedIn: number) {
  const handle = new URL(request.url).pathname.slice(2).replace(/\/$/, '').toLowerCase();
  return fetchAndKeep(`/v1/racks/${handle}`, cacheNames.racks, offlineRacks, startedIn).catch(
    () => undefined,
  );
}

export function handleRequests() {
  const data = networkFirst(cacheNames.data, { max: limits.data, label: true });
  const session = networkFirst(cacheNames.data, {
    max: limits.data,
    label: true,
    observe: observeAccount,
  });
  const racks = networkFirst(cacheNames.racks, { max: offlineRacks, label: true });
  const visitorCatalogue = new StaleWhileRevalidate({
    cacheName: cacheNames.catalogue,
    matchOptions,
    // Asked without cookies, so what is kept here is never anyone's own.
    fetchOptions: { credentials: 'omit' },
    plugins: [new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 7 * 24 * 60 * 60 })],
  });
  const memberCatalogue: Strategy = data;

  const forKind: Partial<Record<Kind, Parameters<typeof registerRoute>[1]>> = {
    catalogue: async (options) => {
      const account = await readAccount();
      // Until the service has said this is a visitor, treat the answer as personal.
      const visitor = account?.handle === null;
      return (visitor ? visitorCatalogue : memberCatalogue).handle(options);
    },
    session: (options) => session.handle(options),
    rack: (options) => racks.handle(options),
    data: (options) => data.handle(options),
    page: pageStrategy(cacheNames.pages, limits.pages),
    'rack-page': pageStrategy(cacheNames.rackPages, offlineRacks, {
      allow: (request) => !new URL(request.url).searchParams.has('app'),
      kept: keepRackData,
    }),
    'network-page': ({ request }) => fetch(request).catch(() => toOffline(request.url)),
    'offline-page': ({ request }) => fetch(request).catch(offlinePage),
  };

  for (const [kind, handler] of Object.entries(forKind)) {
    registerRoute(
      ({ request, url }) =>
        classify({ method: request.method, url, mode: request.mode }, self.location.origin) === kind,
      handler,
    );
  }
}

const signInPaths = ['/v1/auth/passkeys/register', '/v1/auth/passkeys/sign-in', '/v1/auth/email-links/use'];

/** Changes that alter who is signed in, or what your saved rack should say. */
export function watchChanges() {
  // Signing out, and deleting the account.
  registerRoute(
    ({ url, sameOrigin }) => sameOrigin && ['/v1/session', '/v1/me'].includes(url.pathname),
    async ({ request }) => {
      const response = await fetch(request);
      if (response.ok) await forgetAccount(endPushSubscription);
      return response;
    },
    'DELETE',
  );

  registerRoute(
    ({ url, sameOrigin }) => sameOrigin && signInPaths.includes(url.pathname),
    async ({ request }) => {
      const startedIn = currentEpoch();
      const response = await fetch(request);
      await observeAccount(response.clone(), startedIn);
      return response;
    },
    'POST',
  );

  // Every change to your rack answers with the whole rack: keep that as the saved copy.
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
    registerRoute(
      ({ url, sameOrigin }) =>
        sameOrigin && /^\/v1\/me\/(rack(\/.*)?|wants\/[^/]+\/install)$/.test(url.pathname),
      async ({ request }) => {
        const startedIn = currentEpoch();
        const response = await fetch(request);
        if (isStorable(response) && startedIn === currentEpoch()) {
          const cache = await caches.open(cacheNames.data);
          await cache.put('/v1/me/rack', await stamp(response.clone()));
          if (startedIn !== currentEpoch()) await cache.delete('/v1/me/rack', matchOptions);
        }
        return response;
      },
      method,
    );
  }
}
