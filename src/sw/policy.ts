/** What may be kept on this device, and how. Pure, so that it can be tested on its own. */
import { appConfig } from '~/app.config';
import { cacheNames } from './names';

export type Kind =
  /** Left to the browser entirely. */
  | 'untouched'
  /** A page that is fetched but never kept. */
  | 'network-page'
  | 'offline-page'
  | 'page'
  | 'rack-page'
  | 'catalogue'
  | 'rack'
  | 'session'
  | 'data';

export interface Asked {
  method: string;
  url: URL;
  mode: string;
}

const secretParams = ['token', 'key'];
export const hasSecret = (url: URL) => secretParams.some((name) => url.searchParams.has(name));

/** Addresses that are themselves a way in: never kept, and never repeated in another address. */
export const isPrivateAddress = (url: URL): boolean =>
  hasSecret(url) || leadsToPrivate(url) || url.pathname === '/auth/email' || under(url.pathname, '/join');

/** The sign-in page carries the address to go back to, which can hold a private link's key. */
function leadsToPrivate(url: URL): boolean {
  const next = url.searchParams.get('next');
  return next !== null && URL.canParse(next, url) && isPrivateAddress(new URL(next, url));
}

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

const neverData = [
  '/v1/moderation',
  '/v1/me/export',
  '/v1/me/push-subscriptions',
  '/v1/mock',
  '/v1/auth',
  '/v1/push',
];

function classifyPage(url: URL): Kind {
  const path = url.pathname;
  if (['/v1', '/og', '/badge', '/healthz'].some((prefix) => under(path, prefix))) return 'untouched';
  if (isPrivateAddress(url) || under(path, '/moderation')) return 'network-page';
  if (path === '/offline') return 'offline-page';
  return /^\/@[^/]+\/?$/.test(path) ? 'rack-page' : 'page';
}

function classifyData(url: URL): Kind {
  const path = url.pathname;
  if (hasSecret(url) || neverData.some((prefix) => under(path, prefix))) return 'untouched';
  if (under(path, '/v1/apps')) return 'catalogue';
  if (path === '/v1/session') return 'session';
  if (/^\/v1\/racks\/[^/]+$/.test(path)) return 'rack';
  if (under(path, '/v1/racks') || under(path, '/v1/me')) return 'data';
  return 'untouched';
}

export function classify({ method, url, mode }: Asked, origin: string): Kind {
  if (method !== 'GET' || url.origin !== origin) return 'untouched';
  if (mode === 'navigate') return classifyPage(url);
  return under(url.pathname, '/v1') ? classifyData(url) : 'untouched';
}

export interface Store {
  cacheName: string;
  max: number;
}

const { offlineRacks } = appConfig;
const data: Store = { cacheName: cacheNames.data, max: 60 };

/** Where each kind of answer about a person is kept. The catalogue has rules of its own. */
export const stores = {
  page: { cacheName: cacheNames.pages, max: 30 },
  'rack-page': { cacheName: cacheNames.rackPages, max: offlineRacks },
  rack: { cacheName: cacheNames.racks, max: offlineRacks },
  session: data,
  data,
} satisfies Partial<Record<Kind, Store>>;

/**
 * Where the answer to a request is kept, or nothing if it must not be. The one
 * rule both for what a page asks for and for what the worker fetches itself.
 */
export function storeFor(asked: Asked, origin: string): Store | undefined {
  const kept: Partial<Record<Kind, Store>> = stores;
  return kept[classify(asked, origin)];
}

/** Only a complete, successful answer that does not forbid it is ever kept. */
export function isStorable(response: { status: number; headers: Headers }) {
  return response.status === 200 && !/no-store/i.test(response.headers.get('Cache-Control') ?? '');
}

/** An answer that says the saved copy must not be shown again. */
export const isGone = (status: number) => [401, 403, 404, 410].includes(status);

/** The server in front is up but the service is not. A saved copy is better than that. */
export const isUnreachable = (status: number) => status >= 502 && status <= 504;

/**
 * The address a page is kept under. `source` only says how the app was opened,
 * and `app` only says which unit of a rack is pulled out.
 */
export function pageKey(address: string) {
  const url = new URL(address);
  url.searchParams.delete('source');
  if (/^\/@[^/]+\/?$/.test(url.pathname)) url.searchParams.delete('app');
  url.hash = '';
  return url.href;
}
