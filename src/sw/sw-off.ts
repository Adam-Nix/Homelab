/**
 * The switch-off worker, shipped by building with `SW_OFF=1`. It replaces a
 * worker that misbehaves, deletes everything it saved and removes itself.
 * No page is reloaded: each one gets the plain website the next time it loads.
 */
declare const self: ServiceWorkerGlobalScope;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
      await self.registration.unregister();
    })(),
  );
});

export {};
