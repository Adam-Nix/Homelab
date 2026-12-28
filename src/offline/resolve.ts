import { newId } from '~/rules/new-id';
import type { MyRack } from '~/api/contract/racks';
import { applyEdit, idsFor } from './apply-edit';
import { converge } from './converge';
import type { QueuedEdit, ServerCopy } from './queue';

export const applyQueued = (rack: MyRack, entries: QueuedEdit[]): MyRack =>
  entries.reduce(
    (next, { edit, createdAt, key }) => applyEdit(next, edit, new Date(createdAt), idsFor(key)),
    rack,
  );

/**
 * What "this device's version" is, when set against the account's. Who can see
 * the rack is the account's unless a change made here says otherwise: an older
 * copy must never make a rack more open than its owner last left it.
 */
export function thisVersion(shown: MyRack, account: MyRack, edits: QueuedEdit[]): MyRack {
  const chosen = edits.some(({ edit }) => edit.kind === 'rack' && edit.input.visibility !== undefined);
  return chosen ? shown : { ...shown, visibility: account.visibility };
}

/** Everything typed that the service has had to be asked about. */
const words = (rack: MyRack) => [
  ...[...rack.items, ...rack.stopped].flatMap((one) => [one.note, one.app.name, one.app.summary]),
  ...rack.hardware.flatMap((one) => one.name ?? []),
];

/** Names the two versions a question is about: anything that changes either changes this. */
export const questionId = (theirs: ServerCopy, edits: QueuedEdit[]) =>
  [theirs.etag, ...edits.map((one) => one.key)].join(' ');

/** Keeping my version: the service's copy is brought to what this device showed. */
export function keepMine(base: ServerCopy, theirs: ServerCopy, edits: QueuedEdit[]): QueuedEdit[] {
  const first = edits[0];
  if (!first) return [];
  const known = new Set([...words(base.rack), ...words(theirs.rack)]);
  const ends = {
    theirs: theirs.rack,
    mine: thisVersion(applyQueued(base.rack, edits), theirs.rack, edits),
    edits,
    unknown: new Set(base.bare),
    seen: (note: string) => known.has(note),
  };
  return converge(ends, (edit) => ({
    handle: first.handle,
    key: newId(),
    edit,
    etag: theirs.etag,
    chosen: true,
    createdAt: new Date().toISOString(),
  }));
}
