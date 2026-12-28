import { newId } from '~/rules/new-id';
import type { AppRef } from '~/api/contract/catalogue';
import type { AddItem, Change, MyRack, RackItem, StoppedItem } from '~/api/contract/racks';
import { describeHardware, machineOf, machinesFrom } from '~/rules/machines';
import { appKey, fold } from './identity';
import type { RackEdit } from './rack-edit';

/** A stopped entry made on this device also remembers where it was, so undo can put it back. */
export interface LocalStopped extends StoppedItem {
  was?: { item: RackItem; index: number };
}

export type NewId = () => string;

const randomId: NewId = () => `local-${newId()}`;

/** Ids that come out the same every time the same waiting edit is applied. */
export function idsFor(key: string): NewId {
  let used = 0;
  return () => `local-${key}${used++ ? `-${used}` : ''}`;
}

interface AddEntry {
  input: AddItem;
  app: AppRef;
}

interface Step {
  rack: MyRack;
  at: string;
  newId: NewId;
}

/** The service’s test for a duplicate: by name for someone’s own app, by id otherwise. */
export const isRunning = (rack: MyRack, { input, app }: AddEntry) => {
  const name = input.custom?.name.trim();
  return name === undefined
    ? rack.items.some((item) => item.app.id === app.id)
    : rack.items.some((item) => fold(item.app.name) === fold(name));
};

function putOnTop({ rack, at, newId }: Step, { input, app }: AddEntry): MyRack {
  const id = newId();
  const shown = input.custom ? { ...app, id: `own-${id}`, slug: null, name: input.custom.name.trim() } : app;
  // Whose rack it came from needs their name, which only the service can give.
  const item = {
    id,
    app: shown,
    note: (input.note ?? '').trim(),
    addedAt: at,
    creditedTo: null,
    hostId: machineOf(rack.hardware, input),
  };
  return {
    ...rack,
    items: [item, ...rack.items],
    stopped: rack.stopped.filter((stopped) => stopped.app.id !== shown.id),
    viewer: { ...rack.viewer, wantedAppIds: rack.viewer.wantedAppIds.filter((one) => one !== shown.id) },
  };
}

function importAll(step: Step, entries: AddEntry[]): MyRack {
  const seen = new Set<string>();
  const fresh = entries.filter((entry) => {
    const custom = entry.input.custom;
    const key = custom ? `name:${fold(custom.name.trim())}` : appKey(entry.app);
    if (isRunning(step.rack, entry) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // Last first, so that the first one given ends up on top.
  return fresh.reduceRight((rack, entry) => putOnTop({ ...step, rack }, entry), step.rack);
}

function remove({ rack, at, newId }: Step, itemId: string): MyRack {
  const index = rack.items.findIndex((item) => item.id === itemId);
  const item = rack.items[index];
  if (!item) return rack;
  const stopped: LocalStopped = {
    id: newId(),
    app: item.app,
    reason: null,
    note: '',
    movedTo: null,
    stoppedAt: at,
    was: { item, index },
  };
  return {
    ...rack,
    items: rack.items.filter((one) => one !== item),
    stopped: [stopped, ...rack.stopped],
  };
}

function restore({ rack, newId }: Step, stoppedId: string): MyRack {
  const stopped: LocalStopped | undefined = rack.stopped.find((one) => one.id === stoppedId);
  if (!stopped || rack.items.some((item) => item.app.id === stopped.app.id)) return rack;
  // Taken out somewhere else: only the service knows the old place, so the bottom stands in.
  const { item, index } = stopped.was ?? {
    item: { id: newId(), app: stopped.app, note: '', addedAt: stopped.stoppedAt, creditedTo: null },
    index: rack.items.length,
  };
  const items = [...rack.items];
  items.splice(Math.min(index, items.length), 0, item);
  return { ...rack, items, stopped: rack.stopped.filter((one) => one !== stopped) };
}

function giveReason(rack: MyRack, edit: Extract<RackEdit, { kind: 'reason' }>): MyRack {
  const { reason, note, movedToAppId } = edit.input;
  const stopped = rack.stopped.find((one) => one.id === edit.stoppedId);
  if (!stopped || movedToAppId === stopped.app.id) return rack;
  const known = () =>
    [...rack.items, ...rack.stopped].find((one) => one.app.id === movedToAppId)?.app ?? null;
  const next: StoppedItem = {
    ...stopped,
    reason,
    note: note === undefined ? stopped.note : note.trim(),
    movedTo:
      movedToAppId === undefined ? stopped.movedTo : movedToAppId === null ? null : (edit.movedTo ?? known()),
  };
  return { ...rack, stopped: rack.stopped.map((one) => (one === stopped ? next : one)) };
}

function reorder(rack: MyRack, itemIds: string[]): MyRack {
  const byId = new Map(rack.items.map((item) => [item.id, item]));
  const items = [...new Set(itemIds)].flatMap((id) => byId.get(id) ?? []);
  const complete = items.length === byId.size && itemIds.length === byId.size;
  return complete ? { ...rack, items } : rack;
}

function editRack(
  { rack, at, newId }: Step,
  { visibility, finish, hardware }: Extract<RackEdit, { kind: 'rack' }>['input'],
): MyRack {
  const next = { ...rack, visibility: visibility ?? rack.visibility, finish: finish ?? rack.finish };
  if (!hardware) return next;
  next.hardware = machinesFrom(hardware, rack.hardware, newId);
  if (describeHardware(hardware) === describeHardware(rack.hardware)) return next;
  const change: Change = { id: `hardware-${newId()}`, kind: 'hardware', app: null, at };
  return { ...next, changes: [change, ...rack.changes] };
}

function place(rack: MyRack, places: Extract<RackEdit, { kind: 'place' }>['places']): MyRack {
  const wanted = new Map(places.map((one) => [one.itemId, one.hostId]));
  if (!rack.items.some((item) => wanted.has(item.id))) return rack;
  const items = rack.items.map((item) => {
    const hostId = wanted.get(item.id);
    return hostId === undefined ? item : { ...item, hostId };
  });
  return { ...rack, items };
}

function change(step: Step, edit: RackEdit): MyRack {
  const { rack } = step;
  switch (edit.kind) {
    case 'add':
      return isRunning(rack, edit) ? rack : putOnTop(step, edit);
    case 'import':
      return importAll(step, edit.items);
    case 'note':
      return rack.items.some((item) => item.id === edit.itemId)
        ? {
            ...rack,
            items: rack.items.map((item) =>
              item.id === edit.itemId ? { ...item, note: edit.note.trim() } : item,
            ),
          }
        : rack;
    case 'remove':
      return remove(step, edit.itemId);
    case 'restore':
      return restore(step, edit.stoppedId);
    case 'reason':
      return giveReason(rack, edit);
    case 'forget':
      return rack.stopped.some((one) => one.id === edit.stoppedId)
        ? { ...rack, stopped: rack.stopped.filter((one) => one.id !== edit.stoppedId) }
        : rack;
    case 'reorder':
      return reorder(rack, edit.itemIds);
    case 'place':
      return place(rack, edit.places);
    case 'rack':
      return editRack(step, edit.input);
    // A kind from some other version of the app changes nothing.
    default:
      return rack;
  }
}

/** The changes list, worked out the way the service does it: newest first, at most twelve. */
function changesOf(rack: MyRack): Change[] {
  return [
    ...rack.items.map((item) => ({
      id: `added-${item.id}`,
      kind: 'added' as const,
      app: item.app,
      at: item.addedAt,
    })),
    ...rack.stopped.map((one) => ({
      id: `stopped-${one.id}`,
      kind: 'stopped' as const,
      app: one.app,
      at: one.stoppedAt,
    })),
    ...rack.changes.filter((one) => one.kind === 'hardware'),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 12);
}

/**
 * The rack as it will look once the service has made this change. An edit that
 * points at something no longer there changes nothing.
 */
export function applyEdit(rack: MyRack, edit: RackEdit, now: Date, newId: NewId = randomId): MyRack {
  const at = now.toISOString();
  const next = change({ rack, at, newId }, edit);
  if (next === rack) return rack;
  return {
    ...next,
    changes: changesOf(next),
    updatedAt: at,
    viewer: { ...next.viewer, ownAppIds: next.items.map((item) => item.app.id) },
  };
}
