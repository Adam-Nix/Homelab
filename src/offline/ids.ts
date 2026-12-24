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
    case 'reason':
    case 'forget':
      return { ...edit, stoppedId: real(edit.stoppedId) };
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
      if (found) pairs.push([one.id, found.id]);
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
