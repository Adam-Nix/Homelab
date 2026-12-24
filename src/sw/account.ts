/**
 * Whose saved copies these are. Every change of account moves the epoch on and
 * throws away what belonged to the last one. A request remembers the epoch it
 * started in, and its answer is only kept if that is still the current one, so
 * a reply that arrives after signing out cannot put the data back.
 */
import { accountKey, cacheNames, changedKey, privatePrefix } from './names';

export interface Account {
  /** Null for a visitor. */
  handle: string | null;
}

let epoch = 0;
let queue: Promise<unknown> = Promise.resolve();

export const currentEpoch = () => epoch;

/** One change at a time, so two answers cannot interleave. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

/** Null when nothing has been seen since the private caches were last emptied. */
export async function readAccount(): Promise<Account | null> {
  const saved = await (await caches.open(cacheNames.account)).match(accountKey);
  // Only this module writes the entry.
  return saved ? ((await saved.json()) as Account) : null;
}

async function record(handle: string | null) {
  const cache = await caches.open(cacheNames.account);
  await cache.put(accountKey, Response.json({ handle } satisfies Account));
}

async function empty(onChange: () => Promise<unknown>) {
  epoch += 1;
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(privatePrefix)).map((name) => caches.delete(name)),
  );
  await onChange().catch(() => undefined);
}

/**
 * Signing out, or deleting the account. When only a page says so, who is here
 * now is left unsaid, so that answers stay treated as personal.
 */
export function forgetAccount(onChange: () => Promise<unknown>, after: 'visitor' | 'unsaid' = 'visitor') {
  return inTurn(async () => {
    await empty(onChange);
    if (after === 'visitor') await record(null);
  });
}

/**
 * The service said who is signed in. An answer asked for before the last change
 * of account is ignored, which gives null. Otherwise this gives the epoch it
 * belongs to.
 */
export function noteAccount(handle: string | null, onChange: () => Promise<unknown>, startedIn = epoch) {
  return inTurn(async () => {
    if (startedIn !== epoch) return null;
    const before = await readAccount();
    if ((before?.handle ?? null) !== handle) await empty(onChange);
    await record(handle);
    return epoch;
  });
}

/** When your last change was made. Copies older than this are only for when there is no connection. */
export async function changedAt() {
  const saved = await (await caches.open(cacheNames.account)).match(changedKey);
  return saved ? saved.text() : null;
}

/** Stops answers that were on their way from before a change from being kept. */
export const supersede = () => {
  epoch += 1;
};

export function markChanged() {
  return inTurn(async () => {
    supersede();
    const cache = await caches.open(cacheNames.account);
    await cache.put(changedKey, new Response(new Date().toISOString()));
  });
}

/** The handle in a session or sign-in answer. Undefined when it is not one. */
export function handleIn(body: unknown): string | null | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  if ('session' in body) return handleIn(body.session);
  if (!('person' in body)) return undefined;
  const { person } = body;
  if (person === null) return null;
  if (typeof person !== 'object' || !('handle' in person)) return undefined;
  return typeof person.handle === 'string' ? person.handle : undefined;
}
