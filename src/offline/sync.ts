import { pinnedApi } from '~/api/browser-client';
import type { ApiClient, ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { ApiError, MalformedResponseError, OfflineError } from '~/api/errors';
import { applyEdit, idsFor } from './apply-edit';
import { alike } from './compare';
import { dependents, keepPlaces, newAliases, renamed, withRealIds } from './ids';
import { meet } from './meet';
import { messages } from './messages';
import type { EditQueue, QueuedEdit, ServerCopy } from './queue';

export interface SyncContext {
  handle: string;
  queue: EditQueue;
  /** Only for reading: changes go through a client pinned to the verified session. */
  api: ApiClient;
  /** True once this device has been cleared: nothing more may be sent or written. */
  cancelled: () => boolean;
  /** Called with every newer copy of the rack from the service. */
  confirmed: (result: ApiResult<MyRack>, retried: boolean) => void;
}

export type SyncEnd =
  | { state: 'done' }
  | { state: 'waiting'; retryAfterMs?: number }
  | { state: 'sign-in' }
  | { state: 'conflict'; theirs: ServerCopy; about: string[] };

function send(api: ApiClient, { edit, key }: QueuedEdit, server: ServerCopy) {
  const ifMatch = server.etag;
  const once = { idempotencyKey: key };
  // An app whose adding was refused must not sink what was said about the others.
  const known = (id: string) => !id.startsWith('local-') || server.rack.items.some((item) => item.id === id);
  switch (edit.kind) {
    case 'add':
      return api.addItem({ body: edit.input, ifMatch }, once);
    case 'import':
      return api.importItems({ body: { items: edit.items.map((one) => one.input) }, ifMatch }, once);
    case 'note': {
      const { note, acceptPrivacyWarning } = edit;
      return api.editItem({ params: { id: edit.itemId }, body: { note, acceptPrivacyWarning }, ifMatch });
    }
    case 'remove':
      return api.removeItem({ params: { id: edit.itemId }, ifMatch });
    case 'restore':
      return api.restoreStopped({ params: { id: edit.stoppedId }, ifMatch });
    case 'reason':
      return api.editStopped({ params: { id: edit.stoppedId }, body: edit.input, ifMatch });
    case 'forget':
      return api.deleteStopped({ params: { id: edit.stoppedId }, ifMatch });
    case 'reorder':
      return api.reorderItems({ body: { itemIds: edit.itemIds.filter(known) }, ifMatch });
    case 'place':
      return api.placeItems({ body: { places: edit.places.filter((one) => known(one.itemId)) }, ifMatch });
    case 'rack':
      return api.editRack({ body: edit.input, ifMatch });
  }
}

/** A client that can only act as the person these edits belong to, and the token it is pinned to. */
interface Verified {
  api: ApiClient;
  token: string;
}

/** Whether a reply is about someone else: another tab signed in between two requests. */
const notOurs = (context: SyncContext, reply: ApiResult<MyRack>) =>
  reply.data.owner.handle !== context.handle;

/** The service has this edit: take it off the queue and point later ones at the real ids. */
async function settle(
  context: SyncContext,
  head: QueuedEdit,
  reply: ApiResult<MyRack>,
): Promise<SyncEnd | null> {
  if (notOurs(context, reply)) return { state: 'sign-in' };
  if (context.cancelled()) return { state: 'done' };
  // Tried before, so it may have been done then. The reply is the rack as it is now, and can hold what
  // another device changed in between.
  const repeated = head.attempted === true && (head.edit.kind === 'add' || head.edit.kind === 'import');
  await context.queue.update(context.handle, (record) => {
    const base = record.server?.rack ?? reply.data;
    const predicted = applyEdit(base, head.edit, new Date(head.createdAt), idsFor(head.key));
    const aliases = newAliases(predicted, reply.data);
    const edits = record.edits
      .filter((one) => one.key !== head.key)
      .map((one) => ({ ...one, edit: renamed(one.edit, aliases) }));
    const mine = withRealIds(predicted, aliases);
    // With the old version the next edit is refused, and then checked against those changes.
    const server =
      repeated && edits.length > 0 && record.server && !alike(mine, reply.data)
        ? { ...record.server, rack: mine }
        : { rack: keepPlaces(predicted, reply.data, aliases), etag: reply.etag ?? '' };
    return {
      ...record,
      server,
      edits,
      aliases: { ...record.aliases, ...aliases },
      notBefore: 0,
    };
  });
  context.confirmed(reply, head.attempted ?? false);
  return null;
}

/** The version we sent was old: fetch the newer one and see how the waiting edits fit it. */
async function catchUp(context: SyncContext, head: QueuedEdit, api: ApiClient): Promise<SyncEnd | null> {
  const reply = await api.getMyRack();
  // A saved copy says nothing about what the service holds now.
  if (reply.savedAt) return { state: 'waiting' };
  if (notOurs(context, reply)) return { state: 'sign-in' };
  if (context.cancelled()) return { state: 'done' };
  const met: { conflict: ServerCopy | null; about: string[] } = { conflict: null, about: [] };
  // Worked out on the record as it is when written, so an edit queued meanwhile is not lost.
  await context.queue.update(context.handle, (record) => {
    if (!record.edits.some((one) => one.key === head.key)) return record;
    const { conflict, change } = meet(record, head, reply.data, reply.etag ?? '');
    const next = change(record);
    met.conflict = conflict;
    met.about = next.edits.map((one) => one.key);
    return next;
  });
  if (met.conflict) return { state: 'conflict', theirs: met.conflict, about: met.about };
  context.confirmed(reply, true);
  return null;
}

/**
 * Takes a refused edit off the queue, with any later one that depended on it,
 * and keeps the reason where the screen can show it.
 */
async function refuse(context: SyncContext, head: QueuedEdit, { problem }: ApiError) {
  if (context.cancelled()) return;
  await context.queue.update(context.handle, (record) => {
    const why = problem.errors?.[0]?.message ?? problem.title;
    const later = record.edits.filter((one) => one.key !== head.key);
    const alsoDropped = dependents(head, later).map(({ key, edit }) => ({ key, edit }));
    const gone = new Set([head.key, ...alsoDropped.map((one) => one.key)]);
    const message = record.server
      ? messages.notSaved(head.edit, record.server.rack, why, alsoDropped.length)
      : why;
    return {
      ...record,
      edits: record.edits.filter((one) => !gone.has(one.key)),
      refused: [...record.refused, { key: head.key, edit: head.edit, alsoDropped, problem, message }],
    };
  });
}

/** Checks that the person signed in now is the one these edits belong to. */
async function verify(context: SyncContext): Promise<Verified | SyncEnd> {
  const { data, savedAt } = await context.api.getSession();
  if (savedAt) return { state: 'waiting' };
  if (data.person?.handle !== context.handle) return { state: 'sign-in' };
  return { api: await pinnedApi(data.csrfToken), token: data.csrfToken };
}

/** A request did not get through. If the service asked for quiet, every later one waits too. */
async function hold(context: SyncContext, error: unknown): Promise<SyncEnd> {
  if (!(error instanceof ApiError) || error.status !== 429) return { state: 'waiting' };
  const retryAfterMs = (error.problem.retryAfterSeconds ?? 30) * 1000;
  if (!context.cancelled()) {
    await context.queue.update(context.handle, (record) => ({
      ...record,
      notBefore: Date.now() + retryAfterMs,
    }));
  }
  return { state: 'waiting', retryAfterMs };
}

/**
 * The service was reached and could not cope with this edit. A gateway's answer
 * for a service that is down (502 to 504) says nothing about the edit.
 */
const choked = (error: unknown) =>
  error instanceof MalformedResponseError ||
  (error instanceof ApiError && error.status >= 500 && (error.status < 502 || error.status > 504));

async function failed(
  context: SyncContext,
  head: QueuedEdit,
  error: unknown,
  used: Verified,
): Promise<SyncEnd | Verified | null> {
  if (choked(error) && !context.cancelled()) {
    await context.queue.update(context.handle, (record) => ({
      ...record,
      edits: record.edits.map((one) =>
        one.key === head.key ? { ...one, failures: (one.failures ?? 0) + 1 } : one,
      ),
    }));
  }
  if (!(error instanceof ApiError)) return { state: 'waiting' };
  const { status } = error;
  if (status === 401) return { state: 'sign-in' };
  if (status === 429) return hold(context, error);
  if (status === 408 || status >= 500) return { state: 'waiting' };
  if (status === 403) {
    // Another tab may have signed in again, or as someone else: neither is the edit's fault.
    const again = await verify(context);
    if ('state' in again || again.token !== used.token) return again;
  }
  await refuse(context, head, error);
  return null;
}

/**
 * Sends the waiting edits one at a time, oldest first. The caller makes sure
 * only one of these runs at once, across tabs.
 */
export async function flush(context: SyncContext): Promise<SyncEnd> {
  let verified: Verified | null = null;
  let moved = 0;
  for (;;) {
    if (context.cancelled()) return { state: 'done' };
    const record = await context.queue.read(context.handle);
    const [head] = record.edits;
    if (!head || !record.server) return { state: 'done' };
    const held = record.notBefore - Date.now();
    if (held > 0) return { state: 'waiting', retryAfterMs: held };
    if (!navigator.onLine) return { state: 'waiting' };
    try {
      if (!verified) {
        const checked = await verify(context);
        if ('state' in checked) return checked;
        verified = checked;
      }
      if (context.cancelled()) return { state: 'done' };
      await context.queue.update(context.handle, (current) => ({
        ...current,
        edits: current.edits.map((one) => (one.key === head.key ? { ...one, attempted: true } : one)),
      }));
      const end = await settle(context, head, await send(verified.api, head, record.server));
      if (end) return end;
      moved = 0;
    } catch (error) {
      // Cleared part way through: what failed no longer matters.
      if (context.cancelled()) return { state: 'done' };
      try {
        if (!verified) return await hold(context, error);
        const isStale = error instanceof ApiError && error.status === 412;
        // A rack that will not hold still, or a token that keeps changing, is tried again later.
        if ((isStale || (error instanceof ApiError && error.status === 403)) && ++moved > 3) {
          return { state: 'waiting' };
        }
        const next: SyncEnd | Verified | null = isStale
          ? await catchUp(context, head, verified.api)
          : await failed(context, head, error, verified);
        if (next && 'state' in next) return next;
        if (next) verified = next;
      } catch (second) {
        if (second instanceof ApiError && second.status === 401) return { state: 'sign-in' };
        if (context.cancelled()) return { state: 'done' };
        if (!(second instanceof ApiError || second instanceof OfflineError)) console.error(second);
        return hold(context, second);
      }
    }
  }
}
