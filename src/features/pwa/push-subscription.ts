/** Turning this device's notifications on and off. */
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';

export type PushState = 'checking' | 'unsupported' | 'install-first' | 'denied' | 'off' | 'on';

/** Not secret: the service's name for this device's subscription. */
const idKey = 'push-id';

export class NoWorkerError extends Error {
  override name = 'NoWorkerError';
}

export const supportsPush = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function currentState(): Promise<PushState> {
  if (!supportsPush()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  // Without permission there is no subscription. Asking anyway also crashes the page in WebKit on Linux.
  if (Notification.permission !== 'granted') return 'off';
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? 'on' : 'off';
}

export function decodeKey(key: string) {
  const text = atob(key.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

const remember = (id: string | null) => {
  try {
    if (id) localStorage.setItem(idKey, id);
    else localStorage.removeItem(idKey);
  } catch {
    // Without storage the service drops the subscription itself once sending to it fails.
  }
};

async function setPreference(push: boolean) {
  const api = await browserApi();
  // The device is what matters; a failed preference is corrected the next time.
  await api.editSettings({ body: { notifications: { push } } }).catch(() => undefined);
}

/** Call only from a tap. Resolves to the state the device ends up in. */
export async function turnOn(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) throw new NoWorkerError();
  const api = await browserApi();
  const { data } = await api.getPushKey();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(data.publicKey),
  });
  try {
    const { endpoint, keys } = subscription.toJSON();
    const saved = await api.subscribePush({
      body: { endpoint: endpoint ?? '', keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' } },
    });
    remember(saved.data.id);
  } catch (error) {
    // Nothing would ever be sent to it, so it should not look switched on.
    await subscription.unsubscribe();
    throw error;
  }
  await setPreference(true);
  return 'on';
}

export async function turnOff(): Promise<PushState> {
  const registration = await navigator.serviceWorker.getRegistration();
  // The device first: that stops the messages even if the service cannot be told.
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
  let id: string | null = null;
  try {
    id = localStorage.getItem(idKey);
  } catch {
    // Nothing remembered.
  }
  if (id) {
    const api = await browserApi();
    await api.unsubscribePush({ params: { id } }).catch((error: unknown) => {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    });
    remember(null);
  }
  await setPreference(false);
  return 'off';
}
