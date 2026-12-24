/** Which requests the worker answers, and from where. */
import { ExpirationPlugin } from 'workbox-expiration';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { appConfig } from '~/app.config';
import {
  changedAt,
  currentEpoch,
  forgetAccount,
  handleIn,
  markChanged,
  noteAccount,
  readAccount,
  supersede,
} from './account';
import { cacheNames, storedAtHeader } from './names';
import { type Kind, classify, isGone, isPrivateAddress, isStorable, pageKey } from './policy';
import { endPushSubscription } from './push';
import { wholeOf } from './pages';
import { dropShared } from './share';
import { discard, discardWhere, keep, saved, trim } from './store';
import { keeping } from './plugins';

declare const self: ServiceWorkerGlobalScope;
declare const SW_VERSION: string;

export const shellCache = `${cacheNames.shellPrefix}${SW_VERSION}`;

const networkTimeoutSeconds = 4;
const matchOptions = { ignoreVary: true };
const { offlineRacks } = appConfig;
const limits = { data: 60, pages: 30 };

const rackPath = (handle: string) => `/v1/racks/${handle}`;

/** The handle in the address of a rack's page or data. */
const handleOf = (address: string) =>
  /^\/(?:@|v1\/racks\/)([^/]+)/.exec(new URL(address).pathname)?.[1]?.toLowerCase() ?? '';

/** Both copies of a rack: its data and its page. */
async function dropRack(handle: string) {
  const is = (url: URL) => handleOf(url.href) === handle.toLowerCase();
  await Promise.all([discardWhere(cacheNames.racks, is), discardWhere(cacheNames.rackPages, is)]);
}

interface Wanted {
  path: string;
  cacheName: string;
  max: number;
  startedIn: number;
  /** Fetch it even when there is a copy already. */
  again?: boolean;
  gone?: () => Promise<void>;
}

/** Fetches something on the worker's own account and keeps it, under the same rules. */
async function fetchAndKeep({ path, cacheName, max, startedIn, again, gone }: Wanted) {
  if (!again && (await saved(cacheName, path))) return;
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
  if (isGone(response.status)) {
    await discard(cacheName, path);
    await gone?.();
  }
  // A redirect means it is not the page that was asked for.
  if (!isStorable(response) || response.redirected || startedIn !== currentEpoch()) return;
  await keep(cacheName, path, response);
  if (startedIn !== currentEpoch()) await discard(cacheName, path);
  else await trim(await caches.open(cacheName), max);
}

/** Your own rack is worth having offline before you first open it that way. */
export async function warmOwnRack() {
  const startedIn = currentEpoch();
  const { data, pages } = cacheNames;
  await Promise.all([
    fetchAndKeep({ path: '/v1/me/rack', cacheName: data, max: limits.data, startedIn, again: true }),
    fetchAndKeep({ path: '/my-rack', cacheName: pages, max: limits.pages, startedIn }),
  ]);
}

/**
 * Makes a page that has been shown whole on this device, however it was reached:
 * the page itself and what it asks for. Only what is missing is fetched.
 */
export async function keepPage(path: string) {
  const url = new URL(path, self.location.origin);
  const kind = classify({ method: 'GET', url, mode: 'navigate' }, self.location.origin);
  const whole = wholeOf(url.pathname);
  if ((kind !== 'page' && kind !== 'rack-page') || !whole) return;
  if (!(await readAccount())) await checkAccount();
  const account = await readAccount();
  // Your own pages answer a visitor with a refusal, so there is nothing to ask for.
  if (!account || (!whole.handle && !account.handle)) return;
  const startedIn = currentEpoch();
  const { handle } = whole;
  const gone = handle ? () => dropRack(handle) : undefined;
  const [pages, data] = handle
    ? [
        { cacheName: cacheNames.rackPages, max: offlineRacks },
        { cacheName: cacheNames.racks, max: offlineRacks },
      ]
    : [
        { cacheName: cacheNames.pages, max: limits.pages },
        { cacheName: cacheNames.data, max: limits.data },
      ];
  await Promise.all([
    fetchAndKeep({ path: url.pathname, ...pages, startedIn, gone }),
    ...whole.data.map((one) => fetchAndKeep({ path: one, ...data, startedIn, gone })),
  ]);
}

/**
 * Believes an answer about who is signed in only if the account has not changed
 * since it was asked for. Gives the epoch the answer belongs to.
 */
async function observeAccount(response: Response, startedIn: number) {
  try {
    if (!response.ok) return null;
    const handle = handleIn(await response.json());
    return handle === undefined ? null : await noteAccount(handle, endPushSubscription, startedIn);
  } catch {
    // Storage that cannot be written must not break signing in.
    return null;
  }
}

/** Asks the service who is signed in. Offline, the last answer stands. */
export async function checkAccount() {
  const startedIn = currentEpoch();
  const response = await fetch('/v1/session', { credentials: 'same-origin', cache: 'no-store' });
  const epoch = await observeAccount(response.clone(), startedIn);
  if (epoch === null) return;
  const handle = handleIn(await response.clone().json());
  // Kept from here too, for pages that arrived with the session already in them.
  await keep(cacheNames.data, '/v1/session', response);
  if (epoch !== currentEpoch()) await discard(cacheNames.data, '/v1/session');
  else if (handle) await warmOwnRack();
}

const offlinePage = async (): Promise<Response> =>
  (await caches.match('/offline', { cacheName: shellCache, ignoreSearch: true, ignoreVary: true })) ??
  Response.error();

/**
 * The offline page has to be opened at its own address: served under another,
 * the page would not match the address bar.
 */
function toOffline(address: string) {
  const url = new URL(address);
  const target = new URL('/offline', self.location.origin);
  if (!isPrivateAddress(url)) target.searchParams.set('from', `${url.pathname}${url.search}`);
  return Response.redirect(target.href, 302);
}

function networkFirst(cacheName: string, options: Parameters<typeof keeping>[1], fetchOptions?: RequestInit) {
  const plugins = [keeping(cacheName, options)];
  const make = (timeout: object) =>
    new NetworkFirst({ cacheName, ...timeout, matchOptions, plugins, ...(fetchOptions && { fetchOptions }) });
  return { quick: make({ networkTimeoutSeconds }), patient: make({}) };
}

/**
 * A slow network is normally a reason to show the saved copy. Not when that copy
 * is from before your own last change: then only having no connection is.
 */
async function pick(cacheName: string, strategies: ReturnType<typeof networkFirst>, address: string) {
  try {
    const copy = await saved(cacheName, address);
    const changed = await changedAt();
    const older = copy && changed && (copy.headers.get(storedAtHeader) ?? '') <= changed;
    return older ? strategies.patient : strategies.quick;
  } catch {
    return strategies.quick;
  }
}

interface Handled {
  event: ExtendableEvent;
  request: Request;
}

function dataStrategy(cacheName: string, max: number, extra: Partial<Parameters<typeof keeping>[1]> = {}) {
  // Past the browser's own cache: there, a second request for an address waits for the first,
  // so one that hangs would hold back every later one.
  const strategies = networkFirst(cacheName, { max, label: true, ...extra }, { cache: 'no-store' });
  return async (options: Handled) => (await pick(cacheName, strategies, options.request.url)).handle(options);
}

function pageStrategy(cacheName: string, max: number, extra: Partial<Parameters<typeof keeping>[1]> = {}) {
  const strategies = networkFirst(cacheName, { max, key: pageKey, mark: true, ...extra });
  return async (options: Handled) => {
    const strategy = await pick(cacheName, strategies, pageKey(options.request.url));
    return strategy.handle(options).catch(() => toOffline(options.request.url));
  };
}

/** A rack page arrives complete, so its data is fetched as well for the offline list. */
function keepRackData(request: Request, startedIn: number) {
  const handle = handleOf(request.url);
  return fetchAndKeep({
    path: rackPath(handle),
    cacheName: cacheNames.racks,
    max: offlineRacks,
    startedIn,
    again: true,
    gone: () => dropRack(handle),
  }).catch(() => undefined);
}

const goneRack = (request: Request) => dropRack(handleOf(request.url));

export function handleRequests() {
  const data = dataStrategy(cacheNames.data, limits.data);
  const session = dataStrategy(cacheNames.data, limits.data, { observe: observeAccount });
  const racks = dataStrategy(cacheNames.racks, offlineRacks, { gone: goneRack });
  const visitorCatalogue = new StaleWhileRevalidate({
    cacheName: cacheNames.catalogue,
    matchOptions,
    // Asked without cookies, so what is kept here is never anyone's own.
    fetchOptions: { credentials: 'omit' },
    plugins: [
      keeping(cacheNames.catalogue, { max: 100 }),
      new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 7 * 24 * 60 * 60 }),
    ],
  });

  const forKind: Partial<Record<Kind, Parameters<typeof registerRoute>[1]>> = {
    catalogue: async (options) => {
      const account = await readAccount().catch(() => null);
      // Until the service has said this is a visitor, treat the answer as personal.
      return account?.handle === null ? visitorCatalogue.handle(options) : data(options);
    },
    session,
    rack: racks,
    data,
    page: pageStrategy(cacheNames.pages, limits.pages),
    'rack-page': pageStrategy(cacheNames.rackPages, offlineRacks, {
      allow: (request) => !new URL(request.url).searchParams.has('app'),
      kept: keepRackData,
      gone: goneRack,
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

/** Which person's rack a change is about: their follow, block or mute button. */
const personIn = (path: string) =>
  /^\/v1\/me\/(?:following\/people|hidden\/(?:blocked|muted))\/([^/]+)$/.exec(path)?.[1];

/** Throws away what a change of yours has made out of date. */
async function afterChange(path: string, reply: Response) {
  await markChanged();
  const person = personIn(path);
  if (person) await dropRack(person);
  // Lists, settings, following and the session are all cheap to fetch again.
  await discardWhere(cacheNames.data, (url) => url.pathname !== '/v1/me/rack');
  await caches.delete(cacheNames.pages);
  const aboutRack = /^\/v1\/me\/(rack(\/.*)?|wants\/[^/]+\/install|settings)$/.test(path);
  if (!aboutRack) return;
  const own = (await readAccount())?.handle;
  if (own) await dropRack(own);
  // A change to your rack answers with the whole rack: keep that as the saved copy.
  const body: unknown = await reply
    .clone()
    .json()
    .catch(() => null);
  if (typeof body === 'object' && body !== null && 'linkKey' in body) {
    await keep(cacheNames.data, '/v1/me/rack', reply);
  } else await discard(cacheNames.data, '/v1/me/rack');
}

const signInPaths = ['/v1/auth/passkeys/register', '/v1/auth/passkeys/sign-in', '/v1/auth/email-links/use'];

/** Changes that alter who is signed in, or make saved copies out of date. */
export function watchChanges() {
  // Signing out, and deleting the account.
  registerRoute(
    ({ url, sameOrigin }) => sameOrigin && ['/v1/session', '/v1/me'].includes(url.pathname),
    async ({ request }) => {
      const response = await fetch(request);
      if (response.ok) {
        await Promise.all([forgetAccount(endPushSubscription), dropShared()]).catch(() => undefined);
      }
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

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
    registerRoute(
      ({ url, sameOrigin }) =>
        sameOrigin &&
        url.pathname.startsWith('/v1/me/') &&
        !url.pathname.startsWith('/v1/me/push-subscriptions'),
      async ({ request, url, event }) => {
        supersede();
        const response = await fetch(request);
        if (!response.ok) return response;
        await afterChange(url.pathname, response.clone()).catch(() => undefined);
        // Routes are only ever matched for fetch events.
        (event as FetchEvent).waitUntil(checkAccount().catch(() => undefined));
        return response;
      },
      method,
    );
  }
}
