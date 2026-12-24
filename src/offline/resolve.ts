import type { MyRack } from '~/api/contract/racks';
import { applyEdit, idsFor } from './apply-edit';
import { converge } from './converge';
import type { QueuedEdit, ServerCopy } from './queue';

export const applyQueued = (rack: MyRack, entries: QueuedEdit[]): MyRack =>
  entries.reduce(
    (next, { edit, createdAt, key }) => applyEdit(next, edit, new Date(createdAt), idsFor(key)),
    rack,
  );

const words = (rack: MyRack) => [...rack.items, ...rack.stopped].map((one) => one.note);

/** Keeping my version: the service's copy is brought to what this device showed. */
export function keepMine(base: ServerCopy, theirs: ServerCopy, edits: QueuedEdit[]): QueuedEdit[] {
  const first = edits[0];
  if (!first) return [];
  const known = new Set([...words(base.rack), ...words(theirs.rack)]);
  const ends = {
    theirs: theirs.rack,
    mine: applyQueued(base.rack, edits),
    edits,
    unknown: new Set(base.bare),
    seen: (note: string) => known.has(note),
  };
  return converge(ends, (edit) => ({
    handle: first.handle,
    key: crypto.randomUUID(),
    edit,
    etag: theirs.etag,
    createdAt: new Date().toISOString(),
  }));
}
