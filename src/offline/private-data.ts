import { browserQueryClient } from '~/app/query-client';
import { clearDraft, dropOthersHeldDraft } from '~/features/draft/draft-rack';
import { askToForget } from '~/features/pwa/registration';
import { tellOtherTabs } from './channel';
import { marks } from './marks';
import { dropQueue, openQueue } from './queue';
import { signedOutRecord } from './signed-out';
import { forgetStores } from './store';

/** The service worker names every cache that holds something of a person's with this. */
const privatePrefix = 'private-';

async function deletePrivateCaches() {
  if (typeof caches === 'undefined') return;
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(privatePrefix)).map((name) => caches.delete(name)),
  );
}

/** The worker could still be saving an answer that was on its way, so it is told as well. */
async function tellWorker() {
  if (!(await askToForget())) throw new Error('The service worker did not confirm.');
}

/** Each step is tried whatever happens to the others. True if all of them worked. */
async function attempt(steps: (() => unknown)[]) {
  const results = await Promise.allSettled(steps.map((step) => Promise.resolve().then(step)));
  for (const result of results) if (result.status === 'rejected') console.error(result.reason);
  return results.every((result) => result.status === 'fulfilled');
}

async function clear(emptyCache: () => void, announce = true) {
  // Written first: a clear cut short is finished the next time.
  const marked = await attempt([marks.startClear]);
  const done = await attempt([
    forgetStores,
    () => (announce ? tellOtherTabs({ cleared: true }) : undefined),
    dropQueue,
    tellWorker,
    deletePrivateCaches,
    emptyCache,
  ]);
  return done && marked ? attempt([marks.finishClear]) : false;
}

/**
 * Removes everything about the signed-in person from this device: saved pages
 * and answers, waiting edits, and the query cache. Called when signing out,
 * when deleting the account, and when a different person turns out to be signed
 * in. False if something could not be removed; it is tried again later.
 */
export const clearPrivateData = () =>
  clear(() => {
    browserQueryClient().clear();
    clearDraft();
  });

/** As above, keeping the session: it is what just said who is here now. */
const clearForGuard = () =>
  clear(
    () => browserQueryClient().removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'session' }),
    // Other tabs were told the first time. Telling them again on each try would keep them reloading.
    !marks.clearPending(),
  );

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
 * Nobody is signed in. A session may simply have run out, so waiting edits stay
 * to be sent when the same person signs in again. Everything else goes.
 */
async function putAway() {
  // First, so that a tab still showing the rack stores no more of it.
  marks.signOut();
  forgetStores();
  const queue = await openQueue();
  for (const record of await queue.all()) {
    if (record.edits.length === 0) await queue.remove(record.handle);
    else await queue.update(record.handle, signedOutRecord);
  }
  browserQueryClient().removeQueries({ queryKey: ['me'] });
  await attempt([tellWorker, deletePrivateCaches]);
}

/** Clears the device when someone else has signed in, or puts it in order when nobody has. */
export async function guardAccount(handle: string | null): Promise<void> {
  try {
    // Until an unfinished clear succeeds, nobody new is taken on.
    if (marks.clearPending() && !(await clearForGuard())) return;
    const previous = marks.lastSeen();
    if (handle === null) {
      if (previous) await putAway();
      return;
    }
    if (previous && previous !== handle) {
      if (!(await clearForGuard())) return;
      dropOthersHeldDraft(handle);
    }
    marks.adopt(handle);
  } catch (error) {
    console.error(error);
  }
}
