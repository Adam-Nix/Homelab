import { setRequestSession } from '~/api/browser-client';
import type { ApiClient, ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { ApiError, OfflineError } from '~/api/errors';
import { applyEdit, idsFor } from './apply-edit';
import { alreadyDone, collides } from './compare';
import { keepPlaces, newAliases, renamed } from './ids';
import { messages } from './messages';
import type { EditQueue, QueuedEdit, ServerCopy } from './queue';

export interface SyncContext {
  handle: string;
  queue: EditQueue;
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
  | { state: 'conflict'; theirs: ServerCopy };

function send(api: ApiClient, { edit, key }: QueuedEdit, server: ServerCopy) {
  const ifMatch = server.etag;
  const once = { idempotencyKey: key };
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
    case 'reorder': {
      // An app whose adding was refused must not sink the whole new order.
      const itemIds = edit.itemIds.filter(
        (id) => !id.startsWith('local-') || server.rack.items.some((item) => item.id === id),
      );
      return api.reorderItems({ body: { itemIds }, ifMatch });
    }
    case 'rack':
      return api.editRack({ body: edit.input, ifMatch });
  }
}

/** The service has this edit: take it off the queue and point later ones at the real ids. */
async function settle(context: SyncContext, head: QueuedEdit, reply: ApiResult<MyRack>) {
  if (context.cancelled()) return;
  await context.queue.update(context.handle, (record) => {
    const base = record.server?.rack ?? reply.data;
    const predicted = applyEdit(base, head.edit, new Date(head.createdAt), idsFor(head.key));
    const aliases = newAliases(predicted, reply.data);
    return {
      ...record,
      server: { rack: keepPlaces(predicted, reply.data, aliases), etag: reply.etag ?? '' },
      edits: record.edits
        .filter((one) => one.key !== head.key)
        .map((one) => ({ ...one, edit: renamed(one.edit, aliases) })),
      aliases: { ...record.aliases, ...aliases },
    };
  });
  context.confirmed(reply, head.attempted ?? false);
}

/** The service's copy moved on. Either our edit is in it, or it fits around it, or a person must choose. */
async function meet(context: SyncContext, head: QueuedEdit): Promise<SyncEnd | null> {
  const reply = await context.api.getMyRack();
  // A saved copy says nothing about what the service holds now.
  if (reply.savedAt) return { state: 'waiting' };
  const record = await context.queue.read(context.handle);
  const base = record.server?.rack ?? reply.data;
  if (alreadyDone(reply.data, head.edit, base)) {
    await settle(context, { ...head, attempted: true }, reply);
    return null;
  }
  const theirs = { rack: keepPlaces(base, reply.data), etag: reply.etag ?? '' };
  if (
    collides(
      base,
      reply.data,
      record.edits.map((one) => one.edit),
    )
  ) {
    return { state: 'conflict', theirs };
  }
  if (context.cancelled()) return { state: 'done' };
  await context.queue.update(context.handle, (current) => ({ ...current, server: theirs }));
  context.confirmed(reply, false);
  return null;
}

/** Takes a refused edit off the queue and keeps the reason where the screen can show it. */
async function refuse(context: SyncContext, head: QueuedEdit, { problem }: ApiError) {
  if (context.cancelled()) return;
  await context.queue.update(context.handle, (record) => {
    const why = problem.errors?.[0]?.message ?? problem.title;
    const message = record.server ? messages.notSaved(head.edit, record.server.rack, why) : why;
    return {
      ...record,
      edits: record.edits.filter((one) => one.key !== head.key),
      refused: [...record.refused, { key: head.key, edit: head.edit, problem, message }],
    };
  });
}

/** Whether the person signed in now is the one these edits belong to. */
async function signedIn(context: SyncContext): Promise<SyncEnd | null> {
  const session = await context.api.getSession();
  if (session.savedAt) return { state: 'waiting' };
  if (session.data.person?.handle !== context.handle) return { state: 'sign-in' };
  // Changes need the session's token, which may not have reached the client yet.
  setRequestSession(session.data);
  return null;
}

async function failed(context: SyncContext, head: QueuedEdit, error: unknown): Promise<SyncEnd | null> {
  if (!(error instanceof ApiError)) return { state: 'waiting' };
  const { status, problem } = error;
  if (status === 401) return { state: 'sign-in' };
  if (status === 429) return { state: 'waiting', retryAfterMs: (problem.retryAfterSeconds ?? 30) * 1000 };
  if (status === 408 || status >= 500) return { state: 'waiting' };
  if (status === 403) {
    // Another tab may have changed who is signed in, which is no fault of the edit.
    const stop = await signedIn(context);
    if (stop) return stop;
  }
  await refuse(context, head, error);
  return null;
}

/**
 * Sends the waiting edits one at a time, oldest first. The caller makes sure
 * only one of these runs at once, across tabs.
 */
export async function flush(context: SyncContext): Promise<SyncEnd> {
  let checked = false;
  let moved = 0;
  for (;;) {
    if (context.cancelled()) return { state: 'done' };
    const record = await context.queue.read(context.handle);
    const [head] = record.edits;
    if (!head || !record.server) return { state: 'done' };
    if (!navigator.onLine) return { state: 'waiting' };
    try {
      if (!checked) {
        const stop = await signedIn(context);
        if (stop) return stop;
        checked = true;
      }
      await context.queue.update(context.handle, (current) => ({
        ...current,
        edits: current.edits.map((one) => (one.key === head.key ? { ...one, attempted: true } : one)),
      }));
      await settle(context, head, await send(context.api, head, record.server));
      moved = 0;
    } catch (error) {
      try {
        const isStale = error instanceof ApiError && error.status === 412;
        // A rack that will not hold still is tried again later.
        if (isStale && ++moved > 3) return { state: 'waiting' };
        const end = isStale ? await meet(context, head) : await failed(context, head, error);
        if (end) return end;
      } catch (second) {
        if (second instanceof ApiError && second.status === 401) return { state: 'sign-in' };
        if (!(second instanceof ApiError || second instanceof OfflineError)) console.error(second);
        return { state: 'waiting' };
      }
    }
  }
}
