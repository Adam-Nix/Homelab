/**
 * The service worker. It is bundled by scripts/build-service-worker.ts and
 * explained in docs/service-worker.md.
 */
import { setCacheNameDetails } from 'workbox-core';
import { type PrecacheEntry, cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { cacheNames } from './names';
import { readPageMessage, sameOriginPath } from './messages';
import { endPushSubscription, handlePush } from './push';
import { forgetAccount } from './account';
import { checkAccount, handleRequests, keepPage, sendOnMoved, shellCache, watchChanges } from './routes';
import { handleShare, takeHeld } from './share';
import { saved } from './store';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] };

/** The empty page that opens when nothing else can. Fetched without cookies: it is nobody's. */
async function saveShell() {
  const response = await fetch('/offline', { credentials: 'omit', cache: 'reload' });
  if (!response.ok) throw new Error('The offline page did not load.');
  await (await caches.open(shellCache)).put('/offline', response);
}

/**
 * Tabs opened before an update still ask for the old scripts, which the new
 * release no longer serves. Without them they would reload by themselves.
 */
async function keepOldAssets() {
  await caches.delete(cacheNames.previousAssets);
  const previous = await caches.open(cacheNames.previousAssets);
  for (const name of await caches.keys()) {
    if (!name.includes('-precache-')) continue;
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (!new URL(request.url).pathname.startsWith('/assets/')) continue;
      const response = await cache.match(request);
      if (response) await previous.put(request, response);
    }
  }
}

self.addEventListener('install', (event) => {
  // Only on an update, and before the new files arrive.
  event.waitUntil(Promise.all([saveShell(), self.registration.active ? keepOldAssets() : null]));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(cacheNames.shellPrefix) && name !== shellCache)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

const quietFor = 2000;

self.addEventListener('message', (event) => {
  const message = readPageMessage(event.data);
  // Only pages of this site can reach the worker, and only for these things.
  if (message?.type === 'skip-waiting') void self.skipWaiting();
  if (message?.type === 'check-account') {
    event.waitUntil(checkAccount().catch(() => undefined));
  }
  if (message?.type === 'keep-page') {
    const path = sameOriginPath(message.path, self.location.origin);
    // Left until the page has had what it needs itself.
    const later = new Promise((resolve) => setTimeout(resolve, quietFor));
    if (path) event.waitUntil(later.then(() => keepPage(path)).catch(() => undefined));
  }
  if (message?.type === 'take-shared-text') event.ports[0]?.postMessage(takeHeld());
  if (message?.type === 'forget-account') {
    const reply = (done: boolean) => event.ports[0]?.postMessage(done);
    event.waitUntil(
      forgetAccount(endPushSubscription, 'unsaid').then(
        () => reply(true),
        () => reply(false),
      ),
    );
  }
});

setCacheNameDetails({ prefix: 'app' });
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
  async ({ request }) => (await saved(cacheNames.previousAssets, request)) ?? fetch(request),
);
sendOnMoved();
handleShare();
watchChanges();
handleRequests();
handlePush();
