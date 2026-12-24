import type { MyRack, RackItem } from '~/api/contract/racks';
import { applyEdit, describeHardware, idsFor } from './apply-edit';
import { alreadyDone } from './compare';
import { appKey } from './identity';
import type { QueuedEdit, ServerCopy } from './queue';
import type { RackEdit } from './rack-edit';

export const applyQueued = (rack: MyRack, entries: QueuedEdit[]): MyRack =>
  entries.reduce(
    (next, { edit, createdAt, key }) => applyEdit(next, edit, new Date(createdAt), idsFor(key)),
    rack,
  );

/** Whether an edit still has something to act on in the service's copy. */
function stillApplies(rack: MyRack, edit: RackEdit): boolean {
  switch (edit.kind) {
    case 'add':
      return !alreadyDone(rack, edit);
    case 'note':
    case 'remove':
      return rack.items.some((item) => item.id === edit.itemId);
    case 'restore':
    case 'reason':
    case 'forget':
      return rack.stopped.some((one) => one.id === edit.stoppedId);
    // The order is settled at the end, once every app is where it will be.
    case 'reorder':
      return false;
    default:
      return true;
  }
}

function addBack(rack: MyRack, { app, note }: RackItem): RackEdit {
  const stopped = rack.stopped.find((one) => appKey(one.app) === appKey(app));
  if (stopped) return { kind: 'restore', stoppedId: stopped.id };
  const custom = { name: app.name, category: app.category, summary: app.summary, caution: app.caution };
  const input = { ...(app.slug === null ? { custom } : { appId: app.id }), note };
  return { kind: 'add', input, app };
}

function fieldFixes(base: MyRack, mine: MyRack, now: MyRack): RackEdit[] {
  const notes = now.items.flatMap((item): RackEdit[] => {
    const wanted = mine.items.find((one) => appKey(one.app) === appKey(item.app));
    if (!wanted || wanted.note === item.note) return [];
    // A note the service already held once has had its privacy question answered.
    const accepted = base.items.some((one) => one.note === wanted.note);
    return [{ kind: 'note', itemId: item.id, note: wanted.note, acceptPrivacyWarning: accepted }];
  });
  const reasons = now.stopped.flatMap((one): RackEdit[] => {
    const wanted = mine.stopped.find((other) => other.id === one.id);
    if (!wanted) return [];
    const input = { reason: wanted.reason, note: wanted.note, movedToAppId: wanted.movedTo?.id ?? null };
    const edit: RackEdit = { kind: 'reason', stoppedId: one.id, input, movedTo: wanted.movedTo };
    return alreadyDone(now, edit) ? [] : [{ ...edit, input: { ...input, acceptPrivacyWarning: true } }];
  });
  const { visibility, finish } = mine;
  const hardware = mine.hardware.map(({ id: _, ...rest }) => rest);
  const differs =
    visibility !== now.visibility ||
    finish !== now.finish ||
    describeHardware(hardware) !== describeHardware(now.hardware);
  const rack: RackEdit[] = differs ? [{ kind: 'rack', input: { visibility, finish, hardware } }] : [];
  return [...notes, ...reasons, ...rack];
}

/** My order, with anything only the service has left on top, where new apps go. */
function orderFix(mine: MyRack, now: MyRack): RackEdit[] {
  const place = new Map(mine.items.map((item, index) => [appKey(item.app), index]));
  const rank = (item: RackItem) => place.get(appKey(item.app)) ?? -1;
  const itemIds = [...now.items].sort((a, b) => rank(a) - rank(b)).map((item) => item.id);
  const edit: RackEdit = { kind: 'reorder', itemIds };
  return alreadyDone(now, edit) ? [] : [edit];
}

/**
 * Keeping my version: the waiting edits replayed onto the service's copy, then
 * whatever is needed for order, notes and settings to match what I was seeing.
 */
export function keepMine(base: MyRack, theirs: ServerCopy, edits: QueuedEdit[]): QueuedEdit[] {
  const mine = applyQueued(base, edits);
  const queue: QueuedEdit[] = [];
  let now = theirs.rack;
  const push = (entry: QueuedEdit) => {
    queue.push(entry);
    now = applyQueued(now, [entry]);
  };
  const first = edits[0];
  if (!first) return [];
  const fresh = (edit: RackEdit): QueuedEdit => ({
    handle: first.handle,
    key: crypto.randomUUID(),
    edit,
    etag: theirs.etag,
    createdAt: new Date().toISOString(),
  });

  for (const entry of edits) if (stillApplies(now, entry.edit)) push(entry);
  // Something I wrote on was taken out elsewhere: keeping mine means having it back.
  for (const { edit } of edits) {
    if (edit.kind !== 'note') continue;
    const wanted = mine.items.find((item) => item.id === edit.itemId);
    if (wanted && !now.items.some((item) => appKey(item.app) === appKey(wanted.app))) {
      push(fresh(addBack(now, wanted)));
    }
  }
  for (const edit of fieldFixes(base, mine, now)) push(fresh(edit));
  for (const edit of orderFix(mine, now)) push(fresh(edit));
  return queue;
}
