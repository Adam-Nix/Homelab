import { newId } from '~/rules/new-id';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { ApiError, OfflineError } from '~/api/errors';
import { keys } from '~/api/queries';
import { channel, tellOtherTabs, type TabMessage } from './channel';
import { collides } from './compare';
import { dependents, keepPlaces, renamed } from './ids';
import { marks } from './marks';
import { messages } from './messages';
import { onlyOneTab } from './lock';
import { type AccountRecord, type QueuedEdit, type ServerCopy, emptyRecord, openQueue } from './queue';
import type { EditOutcome, RackEdit } from './rack-edit';
import { applyQueued, keepMine, questionId } from './resolve';
import { signedOutRecord } from './signed-out';
import { whole } from './whole';
import { type SyncEnd, flush } from './sync';

export interface Snapshot {
  record: AccountRecord;
  syncing: boolean;
  conflict: ServerCopy | null;
  signInNeeded: boolean;
  durable: boolean;
  /** Edits already shown whose turn to be written to this device has not finished. */
  unwritten: string[];
  /** Keys of edits that have had a try which ended with them still waiting, or not. */
  tried: string[];
}

const fromResult = ({ data, etag }: ApiResult<MyRack>): ServerCopy => ({ rack: data, etag: etag ?? '' });

/** The newer of the query's copy and the one kept here: a saved page can be older than our last edit. */
export function newest(result: ApiResult<MyRack>, kept: ServerCopy | null): ServerCopy {
  // The same version kept here also remembers where removed apps used to sit.
  if (kept && (kept.etag === result.etag || kept.rack.updatedAt > result.data.updatedAt)) return kept;
  return fromResult(result);
}

/** The copy the screen builds on: fixed while edits wait, so a clash can be seen. */
export function baseFor(result: ApiResult<MyRack>, record: AccountRecord): ServerCopy {
  const { server, edits } = record;
  // A copy with words taken out only stands in until the whole one is here again.
  const current = server?.stripped && server.etag === result.etag;
  if (edits.length > 0 && server && !current) return whole(server, result.data);
  return newest(result, server?.stripped ? null : server);
}

const signedOut = () =>
  new ApiError({ type: '/problems/sign-in-required', title: messages.signIn, status: 401 });

/** Raised when everything on this device is cleared, so that work under way stops. */
let generation = 0;

export const serverSnapshot = (handle: string): Snapshot => ({
  record: emptyRecord(handle),
  syncing: false,
  conflict: null,
  signInNeeded: false,
  durable: true,
  unwritten: [],
  tried: [],
});

function createStore(handle: string, client: QueryClient) {
  let snapshot = serverSnapshot(handle);
  let writes: Promise<unknown> = Promise.resolve();
  let runs: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  const listeners = new Set<() => void>();
  /** The edits the open question is about. An answer, here or in another tab, replaces or removes them all. */
  let about: string[] = [];
  /** Edits whose caller is still here to be told the outcome. */
  const awaited = new Set<string>();
  const born = generation;
  /** False once this device has been cleared. Asked before every write that follows an await. */
  const alive = () => born === generation && marks.mayKeep(handle);

  const publish = (next: Partial<Snapshot>) => {
    snapshot = { ...snapshot, ...next };
    listeners.forEach((listener) => listener());
  };

  const show = (record: AccountRecord) => {
    const refused = record.refused.filter((one) => !awaited.has(one.key));
    publish({
      record: { ...record, refused },
      // With none of its edits left, the question has been answered.
      conflict: record.edits.some((one) => about.includes(one.key)) ? snapshot.conflict : null,
    });
  };

  /** Reads and writes happen in the order they were asked for. */
  const inTurn = (change?: (record: AccountRecord) => AccountRecord) => {
    const started = generation;
    const next = writes.then(async () => {
      const queue = await openQueue();
      if (started !== generation) return emptyRecord(handle);
      // Nothing is written back to a device that has been cleared, from this tab or any other.
      const allowed = change && marks.mayKeep(handle) ? change : undefined;
      const write =
        allowed && marks.signedOut() ? (kept: AccountRecord) => signedOutRecord(allowed(kept)) : allowed;
      const record = write ? await queue.update(handle, write) : await queue.read(handle);
      if (write) tellOtherTabs({ handle });
      publish({ durable: queue.durable });
      show(record);
      return record;
    });
    writes = next.catch(() => undefined);
    return next;
  };

  const confirmed = (result: ApiResult<MyRack>, retried: boolean) => {
    if (!alive()) return;
    const shown = client.getQueryData<ApiResult<MyRack>>(keys.myRack);
    // Never put one person's rack where another's is showing.
    if (!shown || shown.data.owner.handle === handle) client.setQueryData(keys.myRack, result);
    const stale: QueryKey[] = [keys.rack(handle), keys.roundup, ['explore'], ['compare']];
    // A repeated request can be answered with the reply from the first try, which may be old.
    if (retried) stale.push(keys.myRack);
    for (const queryKey of stale) void client.invalidateQueries({ queryKey });
    void inTurn();
  };

  const schedule = (end: SyncEnd) => {
    clearTimeout(timer);
    if (end.state !== 'waiting') {
      failures = 0;
      return;
    }
    const delay = end.retryAfterMs ?? Math.min(2000 * 2 ** failures++, 300_000);
    timer = setTimeout(() => void sync(), delay);
  };

  const run = async () => {
    const asked = (await inTurn()).edits.map((one) => one.key);
    if (asked.length === 0) return;
    const queue = await openQueue();
    let api;
    try {
      api = await browserApi();
    } catch {
      // Its code has not been downloaded yet, and there is no connection to do it with.
      publish({ tried: asked });
      schedule({ state: 'waiting' });
      return;
    }
    publish({ syncing: true });
    try {
      const cancelled = () => !alive();
      const end = await onlyOneTab(queue, handle, () => flush({ handle, queue, api, cancelled, confirmed }));
      if (cancelled()) return;
      if (!end) {
        // Another tab is sending, or was closed while it did. Either way this one looks again.
        schedule({ state: 'waiting' });
        return;
      }
      // A choice still to be made is not forgotten because the connection dropped.
      const conflict =
        end.state === 'conflict' ? end.theirs : end.state === 'done' ? null : snapshot.conflict;
      if (end.state === 'conflict') about = end.about;
      publish({ conflict, signInNeeded: end.state === 'sign-in' });
      schedule(end);
    } catch (error) {
      // Clearing takes the database away from under whatever was running.
      if (alive()) throw error;
    } finally {
      publish({ syncing: false });
      if (alive()) {
        await inTurn();
        publish({ tried: asked });
        tellOtherTabs({ handle });
      }
    }
  };

  const sync = (): Promise<void> => {
    const next = runs.then(run);
    runs = next.catch((error: unknown) => console.error(error));
    return next;
  };

  async function submit(edit: RackEdit, base: ApiResult<MyRack>): Promise<EditOutcome> {
    if (!marks.mayKeep(handle)) throw signedOut();
    const key = newId();
    const add = (record: AccountRecord): AccountRecord => {
      const server = baseFor(base, record);
      const entry: QueuedEdit = {
        handle,
        key,
        edit: renamed(edit, record.aliases),
        etag: server.etag,
        createdAt: new Date().toISOString(),
      };
      return { ...record, server, edits: [...record.edits, entry] };
    };
    awaited.add(key);
    try {
      // Shown before it is stored or sent.
      publish({ unwritten: [...snapshot.unwritten, key] });
      show(add(snapshot.record));
      await inTurn(add).finally(() =>
        publish({ unwritten: snapshot.unwritten.filter((other) => other !== key) }),
      );
      await sync();
      const record = await inTurn();
      const refusal = record.refused.find(
        (one) => one.key === key || one.alsoDropped?.some((other) => other.key === key),
      );
      if (refusal) {
        // One that was dropped along with another stays listed, under the edit that caused it.
        await inTurn((now) => ({ ...now, refused: now.refused.filter((one) => one.key !== key) }));
        throw new ApiError(refusal.problem);
      }
      const waiting = record.edits.some((one) => one.key === key);
      const rack = applyQueued(baseFor(base, record).rack, record.edits);
      return { status: waiting ? 'waiting' : 'saved', rack, kept: snapshot.durable };
    } finally {
      awaited.delete(key);
    }
  }

  /**
   * Carries out a choice, but only on the two versions it was made between.
   * `shown` names them; where either has moved on, the question is asked again.
   */
  async function resolve(keep: 'mine' | 'theirs', shown?: string) {
    const { conflict, record } = snapshot;
    const asked = shown ?? (conflict && questionId(conflict, record.edits));
    let reply;
    try {
      reply = await (await browserApi()).getMyRack();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
      publish({ signInNeeded: true });
      return;
    }
    if (reply.savedAt) throw new OfflineError('Choosing needs a connection.');
    if (!alive()) return;
    if (reply.data.owner.handle !== handle) {
      publish({ signInNeeded: true });
      return;
    }
    // Nothing was asked, so there is nothing to carry out.
    if (!asked) return;
    const queue = await openQueue();
    const made = await onlyOneTab(queue, handle, async () => {
      let done = false;
      const changed: { to?: ServerCopy; about: string[] } = { about: [] };
      await inTurn((kept) => {
        const theirs = fromResult(reply);
        const base = whole(kept.server ?? theirs, reply.data);
        if (questionId(theirs, kept.edits) !== asked) {
          // Answered in another tab: that answer stands, and there is nothing to ask again.
          if (!kept.edits.some((one) => asked.includes(one.key))) return kept;
          changed.to = { ...theirs, rack: keepPlaces(base.rack, reply.data) };
          changed.about = kept.edits.map((one) => one.key);
          return kept;
        }
        done = true;
        const edits = keep === 'mine' ? keepMine(base, theirs, kept.edits) : [];
        return { ...kept, server: theirs, edits };
      });
      if (changed.to && snapshot.record.edits.length > 0) {
        about = changed.about;
        publish({ conflict: changed.to });
      }
      return done;
    });
    if (!made || !alive()) return;
    publish({ conflict: null });
    confirmed(reply, false);
    await sync();
  }

  /** Puts the service's copy on screen as it is now. False if it cannot be had. */
  async function readAgain() {
    try {
      const reply = await (await browserApi()).getMyRack();
      if (reply.savedAt || reply.data.owner.handle !== handle || !alive()) return false;
      client.setQueryData(keys.myRack, reply);
      await inTurn((record) => {
        const { server: kept, edits } = record;
        const waiting = edits.map((one) => one.edit);
        if (edits.length > 0 && (!kept || collides(kept.rack, reply.data, waiting))) return record;
        const rack = kept ? keepPlaces(kept.rack, reply.data) : reply.data;
        return { ...record, server: { rack, etag: reply.etag ?? '' } };
      });
      return true;
    } catch {
      return false;
    }
  }

  return {
    forgetFailures: () => {
      failures = 0;
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    snapshot: () => snapshot,
    refresh: () => void inTurn(),
    /**
     * Keeps up with the service's copy, for when only an older saved page can be
     * had. Never writes where nothing is kept, so a cleared device stays clear.
     */
    observe: (result: ApiResult<MyRack>) =>
      void inTurn((record) => {
        if (!record.server || record.edits.length > 0) return record;
        const server = newest(result, record.server);
        return server.etag === record.server.etag ? record : { ...record, server };
      }),
    /** The service's copy after a change made outside the queue. */
    adopt: (result: ApiResult<MyRack>) =>
      void inTurn((record) => {
        const { server: kept, edits } = record;
        if (kept && kept.rack.updatedAt > result.data.updatedAt) return record;
        // Moving on would let what was chosen write over something nobody was shown.
        if (edits.some((one) => one.chosen)) return record;
        // Where waiting edits clash with it, the old copy stays so that sending them asks.
        const waiting = edits.map((one) => one.edit);
        if (edits.length > 0 && (!kept || collides(kept.rack, result.data, waiting))) return record;
        const rack = kept ? keepPlaces(kept.rack, result.data) : result.data;
        return { ...record, server: { rack, etag: result.etag ?? '' } };
      }),
    /** Gives up a waiting change, and any later one that only made sense after it. */
    discard: async (key: string) => {
      await inTurn((record) => {
        const head = record.edits.find((one) => one.key === key);
        if (!head) return record;
        const later = record.edits.filter((one) => one !== head);
        const gone = new Set([key, ...dependents(head, later).map((one) => one.key)]);
        return { ...record, edits: record.edits.filter((one) => !gone.has(one.key)) };
      });
      // The service may have taken it after all, so its copy is read again.
      const read = await readAgain();
      await sync();
      return read;
    },
    dismiss: (key: string) =>
      void inTurn((record) => ({ ...record, refused: record.refused.filter((one) => one.key !== key) })),
    submit,
    resolve,
    sync,
    /** Says nothing to screens: redrawing now would only open the store again. */
    stop: () => {
      clearTimeout(timer);
      snapshot = { ...serverSnapshot(handle), durable: snapshot.durable };
    },
  };
}

export type AccountStore = ReturnType<typeof createStore>;

const stores = new Map<string, AccountStore>();
let listening = false;

const syncAll = () => {
  for (const store of stores.values()) void store.sync();
};

/** When the app comes back to the front or back online. Background Sync is not relied on. */
function listen() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  // The browser says online a moment before requests work, so the waits start again
  // from the shortest rather than from the failures made while there was no line.
  window.addEventListener('online', () => {
    for (const store of stores.values()) store.forgetFailures();
    syncAll();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncAll();
  });
  channel?.addEventListener('message', ({ data }: MessageEvent<TabMessage>) => {
    if (data.cleared) forgetStores();
    else if (data.handle) stores.get(data.handle)?.refresh();
  });
}

/** One shared store per account. Opening it sends anything still waiting. */
export function accountStore(handle: string, client: QueryClient): AccountStore {
  const existing = stores.get(handle);
  if (existing) return existing;
  const store = createStore(handle, client);
  stores.set(handle, store);
  listen();
  void store.sync();
  return store;
}

/** Stops all work and drops what is held in memory. Stored data is cleared by the caller. */
export function forgetStores() {
  generation += 1;
  for (const store of stores.values()) store.stop();
  stores.clear();
}
