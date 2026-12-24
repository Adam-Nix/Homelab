/** Showing a pushed message, and opening the right page when it is tapped. */
import { appConfig } from '~/app.config';
import { readPush, sameOriginPath } from './messages';

declare const self: ServiceWorkerGlobalScope;

/** The browser's subscription belongs to whoever made it, so it ends with their session. */
export async function endPushSubscription() {
  const subscription = await self.registration.pushManager.getSubscription();
  await subscription?.unsubscribe();
}

async function openPath(path: string) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const address = new URL(path, self.location.origin).href;
  const already = windows.find((client) => client.url === address);
  // A window on another page is left alone: someone may be typing in it.
  if (already) await already.focus();
  else await self.clients.openWindow(address);
}

export function handlePush() {
  self.addEventListener('push', (event) => {
    const notice = readPush(event.data?.text(), self.location.origin);
    if (!notice) return;
    event.waitUntil(
      self.registration.showNotification(appConfig.name, {
        body: notice.body,
        tag: notice.kind,
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        data: { path: notice.path },
      }),
    );
  });

  self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const data: unknown = event.notification.data;
    const wanted = typeof data === 'object' && data !== null && 'path' in data ? data.path : null;
    event.waitUntil(openPath(sameOriginPath(wanted, self.location.origin) ?? '/notifications'));
  });
}
