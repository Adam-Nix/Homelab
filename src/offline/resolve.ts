import type { MyRack, RackItem } from '~/api/contract/racks';
import { applyEdit, describeHardware, idsFor } from './apply-edit';
import { alreadyDone, runningAs } from './compare';
import { appKey } from './identity';
import type { QueuedEdit, ServerCopy } from './queue';
import type { RackEdit } from './rack-edit';

export const applyQueued = (rack: MyRack, entries: QueuedEdit[]): MyRack =>
  entries.reduce(
    (next, { edit, createdAt, key }) => applyEdit(next, edit, new Date(createdAt), idsFor(key)),
    rack,
  );

/**
 * Edits that add, take out or put back are replayed. Notes, reasons, settings
 * and order are settled afterwards, and only where mine really differ.
 */
function replays(rack: MyRack, edit: RackEdit): boolean {
  switch (edit.kind) {
    case 'add':
      return !runningAs(rack, edit);
    case 'import':
      return true;
    case 'remove':
      return rack.items.some((item) => item.id === edit.itemId);
    case 'restore':
    case 'forget':
      return rack.stopped.some((one) => one.id === edit.stoppedId);
    default:
      return false;
  }
}

function addBack(rack: MyRack, { app, note }: RackItem): RackEdit {
  const stopped = rack.stopped.find((one) => appKey(one.app) === appKey(app));
  if (stopped) return { kind: 'restore', stoppedId: stopped.id };
  const custom = { name: app.name, category: app.category, summary: app.summary, caution: app.caution };
  const input = { ...(app.slug === null ? { custom } : { appId: app.id }), note };
  return { kind: 'add', input, app };
}

const sameApp = <T extends { app: RackItem['app'] }>(list: T[], { app }: T) =>
  list.find((one) => appKey(one.app) === appKey(app));

/** Whether an edit of mine said this note may look private. */
const accepted = (edits: QueuedEdit[], note: string) =>
  edits.some(({ edit }): boolean => {
    if (edit.kind === 'note') return edit.note.trim() === note && Boolean(edit.acceptPrivacyWarning);
    if (edit.kind === 'reason')
      return edit.input.note?.trim() === note && Boolean(edit.input.acceptPrivacyWarning);
    const added = edit.kind === 'add' ? [edit] : edit.kind === 'import' ? edit.items : [];
    return added.some(({ input }) => input.note?.trim() === note && Boolean(input.acceptPrivacyWarning));
  });

function noteFixes(base: MyRack, mine: MyRack, now: MyRack, edits: QueuedEdit[]): RackEdit[] {
  return now.items.flatMap((item): RackEdit[] => {
    const wanted = sameApp(mine.items, item);
    const before = sameApp(base.items, item)?.note ?? '';
    if (!wanted || wanted.note === before || wanted.note === item.note) return [];
    const acceptPrivacyWarning = accepted(edits, wanted.note);
    return [{ kind: 'note', itemId: item.id, note: wanted.note, acceptPrivacyWarning }];
  });
}

function reasonFixes(base: MyRack, mine: MyRack, now: MyRack, edits: QueuedEdit[]): RackEdit[] {
  return now.stopped.flatMap((one): RackEdit[] => {
    const wanted = sameApp(mine.stopped, one);
    if (!wanted) return [];
    const before = sameApp(base.stopped, one);
    const mineChanged = {
      reason: wanted.reason !== (before?.reason ?? null),
      note: wanted.note !== (before?.note ?? ''),
      movedTo: wanted.movedTo?.id !== before?.movedTo?.id,
    };
    if (!Object.values(mineChanged).includes(true)) return [];
    const movedTo = mineChanged.movedTo ? wanted.movedTo : one.movedTo;
    const input = {
      reason: mineChanged.reason ? wanted.reason : one.reason,
      note: mineChanged.note ? wanted.note : one.note,
      movedToAppId: movedTo?.id ?? null,
    };
    const edit: RackEdit = { kind: 'reason', stoppedId: one.id, input, movedTo };
    if (alreadyDone(now, edit)) return [];
    // A note left as it was on the service has had its privacy question answered.
    const acceptPrivacyWarning = input.note === one.note || accepted(edits, input.note);
    return [{ ...edit, input: { ...input, acceptPrivacyWarning } }];
  });
}

/** Only the settings I changed. Visibility never moves unless I moved it. */
function settingsFix(base: MyRack, mine: MyRack, now: MyRack): RackEdit[] {
  const hardware = mine.hardware.map(({ id: _, ...rest }) => rest);
  const input = {
    ...(mine.visibility === base.visibility ? {} : { visibility: mine.visibility }),
    ...(mine.finish === base.finish ? {} : { finish: mine.finish }),
    ...(describeHardware(hardware) === describeHardware(base.hardware) ? {} : { hardware }),
  };
  const edit: RackEdit = { kind: 'rack', input };
  return alreadyDone(now, edit) ? [] : [edit];
}

/** My order, if I changed it, with anything only the service has on top, where new apps go. */
function orderFix(base: MyRack, mine: MyRack, now: MyRack): RackEdit[] {
  const shared = (from: MyRack, other: MyRack) =>
    from.items
      .filter((item) => sameApp(other.items, item))
      .map((item) => appKey(item.app))
      .join();
  if (shared(base, mine) === shared(mine, base)) return [];
  const place = new Map(mine.items.map((item, index) => [appKey(item.app), index]));
  const rank = (item: RackItem) => place.get(appKey(item.app)) ?? -1;
  const itemIds = [...now.items].sort((a, b) => rank(a) - rank(b)).map((item) => item.id);
  const edit: RackEdit = { kind: 'reorder', itemIds };
  return alreadyDone(now, edit) ? [] : [edit];
}

/**
 * Keeping my version: a three-way merge. What I changed from the copy I started
 * on is applied to the service's copy, and nothing else is touched.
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

  for (const entry of edits) if (replays(now, entry.edit)) push(entry);
  // Something I wrote on was taken out elsewhere: keeping mine means having it back.
  for (const { edit } of edits) {
    if (edit.kind !== 'note') continue;
    const wanted = mine.items.find((item) => item.id === edit.itemId);
    const before = wanted && sameApp(base.items, wanted)?.note;
    if (wanted && wanted.note !== before && !sameApp(now.items, wanted)) {
      push(fresh(addBack(now, wanted)));
    }
  }
  for (const edit of noteFixes(base, mine, now, edits)) push(fresh(edit));
  for (const edit of reasonFixes(base, mine, now, edits)) push(fresh(edit));
  for (const edit of settingsFix(base, mine, now)) push(fresh(edit));
  for (const edit of orderFix(base, mine, now)) push(fresh(edit));
  return queue;
}
