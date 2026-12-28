import type { MyRack } from '~/api/contract/racks';
import type { LocalStopped } from './apply-edit';
import { appKey } from './identity';
import type { RackEdit } from './rack-edit';

/** Rewrites ids made on this device to the service's ids, where they are known. */
export function renamed(edit: RackEdit, aliases: Record<string, string>): RackEdit {
  const real = (id: string) => aliases[id] ?? id;
  switch (edit.kind) {
    case 'note':
    case 'remove':
      return { ...edit, itemId: real(edit.itemId) };
    case 'restore':
    case 'forget':
      return { ...edit, stoppedId: real(edit.stoppedId) };
    case 'reason': {
      // Someone's own app has a made-up id of its own until the service names it.
      const { movedToAppId } = edit.input;
      const input = movedToAppId ? { ...edit.input, movedToAppId: real(movedToAppId) } : edit.input;
      return { ...edit, stoppedId: real(edit.stoppedId), input };
    }
    case 'place':
      return { ...edit, places: edit.places.map((one) => ({ ...one, itemId: real(one.itemId) })) };
    case 'reorder':
      return { ...edit, itemIds: edit.itemIds.map(real) };
    default:
      return edit;
  }
}

/**
 * Pairs the ids a prediction made up with those in the service's reply, by app.
 * `predicted` is the copy before the edit with the edit applied here.
 */
export function newAliases(predicted: MyRack, reply: MyRack): Record<string, string> {
  const pairs: [string, string][] = [];
  const match = (local: MyRack['items' | 'stopped'], real: MyRack['items' | 'stopped']) => {
    for (const one of local) {
      if (!one.id.startsWith('local-')) continue;
      const found = real.find((other) => appKey(other.app) === appKey(one.app));
      if (!found) continue;
      pairs.push([one.id, found.id]);
      if (one.app.id.startsWith('own-local-')) pairs.push([one.app.id, found.app.id]);
    }
  };
  match(predicted.items, reply.items);
  match(predicted.stopped, reply.stopped);
  return Object.fromEntries(pairs);
}

/** The service does not say where a stopped app used to sit, so carry over what this device knows. */
export function keepPlaces(known: MyRack, reply: MyRack, aliases: Record<string, string> = {}): MyRack {
  const places = new Map(known.stopped.map((one: LocalStopped) => [aliases[one.id] ?? one.id, one.was]));
  return {
    ...reply,
    stopped: reply.stopped.map((one): LocalStopped => {
      const was = places.get(one.id);
      if (!was) return one;
      const item = { ...was.item, id: aliases[was.item.id] ?? was.item.id };
      return { ...one, was: { ...was, item } };
    }),
  };
}

/** A copy worked out here, with the service's ids put in where they are known. */
export const withRealIds = (rack: MyRack, aliases: Record<string, string>): MyRack => ({
  ...rack,
  items: rack.items.map((one) => ({ ...one, id: aliases[one.id] ?? one.id })),
  stopped: rack.stopped.map((one) => ({ ...one, id: aliases[one.id] ?? one.id })),
});

/** The ids an edit acts on. Without any one of them it still makes sense; without all of them it does not. */
function targets(edit: RackEdit): string[] {
  if (edit.kind === 'place') return edit.places.map((one) => one.itemId);
  if (edit.kind === 'note' || edit.kind === 'remove') return [edit.itemId];
  if (edit.kind === 'restore' || edit.kind === 'reason' || edit.kind === 'forget') return [edit.stoppedId];
  return [];
}

/**
 * The later edits that only make sense after this one: they act on something it
 * would have made, or on something one of them would have made in turn.
 */
export function dependents<T extends { key: string; edit: RackEdit }>(
  head: { key: string },
  later: T[],
): T[] {
  const lost = [head.key];
  return later.filter(({ key, edit }) => {
    const ids = targets(edit);
    const isLost = (id: string) =>
      lost.some((one) => id === `local-${one}` || id.startsWith(`local-${one}-`));
    const depends = ids.length > 0 && ids.every(isLost);
    if (depends) lost.push(key);
    return depends;
  });
}
