/** Registering the service worker, and moving to a new version when the person says so. */
import { useSyncExternalStore } from 'react';
import type { PageMessage } from '~/sw/messages';

/** A long-open app does not navigate, so it has to ask for updates itself. */
const askEvery = 60 * 60 * 1000;

let ready = false;
let reloadRequested = false;
const listeners = new Set<() => void>();

function setReady(next: boolean) {
  ready = next;
  for (const notify of listeners) notify();
}

export function useUpdateReady() {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => ready,
    () => false,
  );
}

function follow(registration: ServiceWorkerRegistration) {
  // Without a controller this is the first install, and there is nothing to update.
  const offer = () => {
    if (registration.waiting && navigator.serviceWorker.controller) setReady(true);
  };
  offer();
  registration.addEventListener('updatefound', () => {
    registration.installing?.addEventListener('statechange', offer);
  });
  let asked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - asked < askEvery) return;
    asked = Date.now();
    registration.update().catch(() => undefined);
  });
}

export async function register() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only the tab where "Reload now" was pressed. Other tabs are left as they are.
    if (reloadRequested) location.reload();
  });
  try {
    follow(await navigator.serviceWorker.register('/sw.js'));
  } catch {
    // Private windows and locked-down browsers refuse. The site works without it.
  }
}

export async function applyUpdate() {
  const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
  // Another tab may already have switched to the new version.
  if (!waiting) {
    location.reload();
    return;
  }
  reloadRequested = true;
  waiting.postMessage({ type: 'skip-waiting' } satisfies PageMessage);
}

/** The worker asks the service itself who is signed in, so a stale page cannot mislead it. */
export async function askToCheckAccount() {
  if (!('serviceWorker' in navigator)) return;
  const { active } = await navigator.serviceWorker.ready;
  active?.postMessage({ type: 'check-account' } satisfies PageMessage);
}

/**
 * Asks the worker to keep the page being shown, so that it opens with no
 * connection however it was reached. Left until things have been quiet, and not
 * done at all for someone saving data.
 */
export function keepThisPage() {
  const { connection } = navigator as { connection?: { saveData?: boolean } }; // Not in every browser.
  if (!('serviceWorker' in navigator) || connection?.saveData) return;
  const path = location.pathname + location.search;
  const ask = async () => {
    const { active } = await navigator.serviceWorker.ready;
    active?.postMessage({ type: 'keep-page', path } satisfies PageMessage);
  };
  // Safari has no idle callback.
  setTimeout(
    () => ('requestIdleCallback' in window ? requestIdleCallback(() => void ask()) : void ask()),
    2000,
  );
}

/**
 * For `clearPrivateData()`: tells the worker to drop its copies and to ignore
 * answers already on their way. True once it has, or when there is no worker.
 * False if it has not answered within two seconds.
 */
export async function askToForget(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return true;
  // Where the browser refuses workers altogether, this throws: there is none to tell.
  const registration = await Promise.resolve()
    .then(() => navigator.serviceWorker.getRegistration())
    .catch(() => undefined);
  const worker = registration?.active;
  if (!worker) return true;
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve) => {
    const done = (confirmed: boolean) => {
      clearTimeout(timer);
      port1.close();
      resolve(confirmed);
    };
    const timer = setTimeout(() => done(false), 2000);
    port1.onmessage = ({ data }) => done(data === true);
    worker.postMessage({ type: 'forget-account' } satisfies PageMessage, [port2]);
  });
}
