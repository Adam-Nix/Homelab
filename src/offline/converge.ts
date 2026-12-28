/**
 * The changes that make the service's copy of the rack say what this device's
 * says. Nothing of the other version is kept: it is what was chosen against.
 *
 * The contract cannot set the dates something was added or stopped, the order of
 * the stopped list, or the credit on an app already there (it is given only when
 * adding, and only while that person still runs the app and can be seen).
 */
import type { MyRack, RackItem, StoppedItem, Visibility } from '~/api/contract/racks';
import { describeHardware, machineOf } from '~/rules/machines';
import { type LocalStopped, applyEdit, idsFor } from './apply-edit';
import { runningAs } from './compare';
import { appKey } from './identity';
import type { QueuedEdit } from './queue';
import type { RackEdit } from './rack-edit';

const openness: Record<Visibility, number> = { private: 0, link: 1, public: 2 };

type Entry = Extract<RackEdit, { kind: 'add' }>;

/** What this device's own edits said when adding an app, or accepted about a note. */
const added = (edits: QueuedEdit[]) =>
  edits.flatMap(({ edit }) => (edit.kind === 'add' ? [edit] : edit.kind === 'import' ? edit.items : []));

/** Whether an edit of mine said these words may look private. */
const accepted = (edits: QueuedEdit[], words: string) =>
  added(edits).some(({ input }) => {
    const said = [input.note, input.custom?.name, input.custom?.summary];
    return Boolean(input.acceptPrivacyWarning) && said.some((one) => one?.trim() === words);
  }) ||
  edits.some(({ edit }) => {
    if (edit.kind === 'note') return edit.note.trim() === words && Boolean(edit.acceptPrivacyWarning);
    if (edit.kind === 'rack') {
      const named = edit.input.hardware?.some((one) => one.name?.trim() === words);
      return Boolean(named) && Boolean(edit.input.acceptPrivacyWarning);
    }
    if (edit.kind !== 'reason') return false;
    return edit.input.note?.trim() === words && Boolean(edit.input.acceptPrivacyWarning);
  });

/** A credit given while offline has no name to show yet, so it is only in the edit that added. */
function creditOf(item: RackItem, edits: QueuedEdit[]) {
  if (item.creditedTo) return item.creditedTo.handle;
  // The made-up id says which edit added it: the same app may have been added twice.
  const by = edits.filter(({ key }) => item.id === `local-${key}` || item.id.startsWith(`local-${key}-`));
  return added(by).find((one) => appKey(one.app) === appKey(item.app))?.input.creditedTo;
}

/** What can only be said of an app while adding it. */
const madeAlike = (a: RackItem, b: RackItem, edits: QueuedEdit[]) =>
  creditOf(a, edits) === creditOf(b, edits) &&
  (a.app.slug !== null ||
    JSON.stringify([a.app.name, a.app.category, a.app.summary, a.app.caution]) ===
      JSON.stringify([b.app.name, b.app.category, b.app.summary, b.app.caution]));

interface Ends {
  /** The service's copy, to be changed. */
  theirs: MyRack;
  /** What this device showed as its own. */
  mine: MyRack;
  /** Waiting edits, for what only they know. */
  edits: QueuedEdit[];
  /** Ids whose words this device no longer has; the service's are left alone. */
  unknown: Set<string>;
  /** Whether the service has held these words before, and so has asked about them. */
  seen: (words: string) => boolean;
}

export function converge(
  { theirs, mine, edits, unknown, seen }: Ends,
  fresh: (edit: RackEdit) => QueuedEdit,
) {
  const queue: QueuedEdit[] = [];
  let now = theirs;
  const push = (edit: RackEdit) => {
    const entry = fresh(edit);
    queue.push(entry);
    now = applyEdit(now, entry.edit, new Date(entry.createdAt), idsFor(entry.key));
  };
  const accept = (words: string) => seen(words) || accepted(edits, words);
  const running = (app: RackItem['app']) => now.items.find((item) => appKey(item.app) === appKey(app));

  /** Adds an app as this device has it: one that was taken out and is unreadable here comes back as it was. */
  const add = (app: RackItem['app'], item?: RackItem) => {
    const hidden = item && unknown.has(item.id) && now.stopped.find((one) => appKey(one.app) === appKey(app));
    if (hidden) {
      push({ kind: 'restore', stoppedId: hidden.id });
      return;
    }
    const { name, category, summary, caution } = app;
    const note = item?.note ?? '';
    const creditedTo = item && creditOf(item, edits);
    // One answer covers all the words sent together, so someone's own app is judged by
    // what it is, and a note nobody has answered for yet follows on its own.
    const described = [name, summary].every((words) => !words || accept(words));
    const later = app.slug === null && note !== '' && !accept(note);
    const input: Entry['input'] = {
      ...(app.slug === null ? { custom: { name, category, summary, caution } } : { appId: app.id }),
      note: later ? '' : note,
      ...(creditedTo ? { creditedTo } : {}),
      acceptPrivacyWarning: app.slug === null ? described : accept(note),
    };
    // A name can be taken by a different kind of app, which has to make way.
    const inTheWay = runningAs(now, { input, app });
    if (inTheWay) push({ kind: 'remove', itemId: inTheWay.id });
    push({ kind: 'add', input, app });
    const made = later && running(app);
    if (made) push({ kind: 'note', itemId: made.id, note });
  };

  const setRack = (input: Extract<RackEdit, { kind: 'rack' }>['input']) => push({ kind: 'rack', input });
  // Hiding comes first and showing comes last, so that nobody sees more on the way.
  if (openness[mine.visibility] < openness[now.visibility]) setRack({ visibility: mine.visibility });

  for (const item of theirs.items) {
    const wanted = mine.items.find((one) => appKey(one.app) === appKey(item.app));
    if (!wanted || (!unknown.has(wanted.id) && !madeAlike(item, wanted, edits))) {
      push({ kind: 'remove', itemId: item.id });
    }
  }

  /** My stopped entries, each with the one that stands for it on the service. */
  const pairs: [LocalStopped, string][] = [];
  const free = (one: StoppedItem) => !pairs.some(([, id]) => id === one.id);
  const pair = (mineOne: StoppedItem, found: StoppedItem | undefined) => {
    if (found) pairs.push([mineOne, found.id]);
  };
  for (const one of mine.stopped)
    pair(
      one,
      now.stopped.find((other) => other.id === one.id),
    );
  const unpaired = () => mine.stopped.filter((one) => !pairs.some(([paired]) => paired === one));
  for (const one of unpaired()) {
    pair(
      one,
      now.stopped.find((other) => free(other) && appKey(other.app) === appKey(one.app)),
    );
  }
  // The only way to list something as stopped is to run it and take it out. Oldest first.
  for (const one of unpaired().reverse() as LocalStopped[]) {
    const item = running(one.app);
    if (!item) add(one.app, one.was?.item);
    const made = running(one.app);
    if (!made) continue;
    push({ kind: 'remove', itemId: made.id });
    pair(one, now.stopped[0]);
  }

  // Someone's own app first: the service will not add one beside a catalogue app of the same name.
  const ownFirst = [...mine.items]
    .reverse()
    .sort((a, b) => Number(a.app.slug !== null) - Number(b.app.slug !== null));
  for (const item of ownFirst) if (!running(item.app)) add(item.app, item);

  for (const item of now.items) {
    const wanted = mine.items.find((one) => appKey(one.app) === appKey(item.app));
    if (!wanted || unknown.has(wanted.id) || wanted.note === item.note) continue;
    push({ kind: 'note', itemId: item.id, note: wanted.note, acceptPrivacyWarning: accept(wanted.note) });
  }

  for (const [wanted, id] of pairs) {
    const one = now.stopped.find((other) => other.id === id);
    if (!one || unknown.has(wanted.id)) continue;
    const { reason, note } = wanted;
    // One of someone's own apps gets a new id each time it is added.
    const known = [...now.items, ...now.stopped].map((entry) => entry.app);
    const movedTo = wanted.movedTo
      ? (known.find((app) => appKey(app) === appKey(wanted.movedTo ?? app)) ?? wanted.movedTo)
      : null;
    if (reason === one.reason && note === one.note && movedTo?.id === one.movedTo?.id) continue;
    const input = { reason, note, movedToAppId: movedTo?.id ?? null, acceptPrivacyWarning: accept(note) };
    push({ kind: 'reason', stoppedId: id, input, movedTo });
  }

  for (const one of now.stopped) if (free(one)) push({ kind: 'forget', stoppedId: one.id });

  const place = new Map(mine.items.map((item, index) => [appKey(item.app), index]));
  const rank = (item: RackItem) => place.get(appKey(item.app)) ?? place.size;
  const itemIds = [...now.items].sort((a, b) => rank(a) - rank(b)).map((item) => item.id);
  if (itemIds.join() !== now.items.map((item) => item.id).join()) push({ kind: 'reorder', itemIds });

  // Each setting on its own, so that one the service refuses does not take the others with it.
  if (mine.visibility !== now.visibility) setRack({ visibility: mine.visibility });
  if (mine.finish !== now.finish) setRack({ finish: mine.finish });
  const ids = (rack: MyRack) => rack.hardware.map((one) => one.id).join();
  if (describeHardware(mine.hardware) !== describeHardware(now.hardware) || ids(mine) !== ids(now)) {
    const names = mine.hardware.flatMap((one) => one.name ?? []);
    setRack({ hardware: mine.hardware, ...(names.every(accept) && { acceptPrivacyWarning: true }) });
  }
  // Last, once every machine is there.
  const places = now.items.flatMap((item) => {
    const wanted = mine.items.find((one) => appKey(one.app) === appKey(item.app));
    const hostId = wanted ? machineOf(mine.hardware, wanted) : null;
    return hostId === machineOf(now.hardware, item) ? [] : [{ itemId: item.id, hostId }];
  });
  if (places.length > 0) push({ kind: 'place', places });
  return queue;
}
