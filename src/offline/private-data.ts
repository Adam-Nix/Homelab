import { browserQueryClient } from '~/app/query-client';
import { dropQueue, openQueue } from './queue';
import { announceCleared, forgetStores } from './store';

/** The service worker names every cache that holds something of a person's with this. */
const privatePrefix = 'private-';
/** Only a handle, to notice when a different person turns up on this device. */
const lastSeen = 'homelab:account';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

async function deletePrivateCaches() {
  if (typeof caches === 'undefined') return;
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(privatePrefix)).map((name) => caches.delete(name)),
  );
}

/** Each step is tried whatever happens to the others. */
async function attempt(steps: (() => unknown)[]) {
  const results = await Promise.allSettled(steps.map((step) => Promise.resolve().then(step)));
  for (const result of results) if (result.status === 'rejected') console.error(result.reason);
}

/**
 * Removes everything about the signed-in person from this device: saved pages
 * and answers, waiting edits, and the query cache. Called when signing out,
 * when deleting the account, and when a different person turns out to be signed in.
 */
export async function clearPrivateData(): Promise<void> {
  await attempt([forgetStores, announceCleared]);
  await attempt([
    dropQueue,
    deletePrivateCaches,
    () => storage()?.removeItem(lastSeen),
    () => browserQueryClient().clear(),
  ]);
}

/** How many changes are on this device only, so that signing out can warn first. */
export async function countWaiting(): Promise<number> {
  try {
    const records = await (await openQueue()).all();
    return records.reduce((total, record) => total + record.edits.length, 0);
  } catch {
    return 0;
  }
}

/**
 * Clears the device when someone else has signed in. With nobody signed in,
 * saved pages go but waiting edits stay: a session may simply have run out, and
 * they are sent when the same person signs in again.
 */
export async function guardAccount(handle: string | null): Promise<void> {
  try {
    const previous = storage()?.getItem(lastSeen) ?? null;
    if (handle === null) {
      if (previous) await deletePrivateCaches();
      return;
    }
    if (previous && previous !== handle) await clearPrivateData();
    storage()?.setItem(lastSeen, handle);
  } catch (error) {
    console.error(error);
  }
}
