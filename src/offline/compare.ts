import type { AppRef } from '~/api/contract/catalogue';
import type { AddItem, MyRack, RackItem, StoppedItem } from '~/api/contract/racks';
import { describeHardware, machineOf } from '~/rules/machines';
import { appKey, fold } from './identity';
import type { RackEdit } from './rack-edit';

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((one) => [one.id, one]));

const sameStopped = (a: StoppedItem, b: StoppedItem) =>
  a.reason === b.reason && a.note === b.note && a.movedTo?.id === b.movedTo?.id;

function itemChanges(baseRack: MyRack, theirRack: MyRack, touched: Set<string>) {
  const [base, theirs] = [baseRack.items, theirRack.items];
  const before = byId(base);
  const after = byId(theirs);
  for (const item of [...base, ...theirs]) {
    const [was, is] = [before.get(item.id), after.get(item.id)];
    if (!was || !is || machineOf(baseRack.hardware, was) !== machineOf(theirRack.hardware, is))
      touched.add(`place:${item.id}`);
    if (was?.note === is?.note) continue;
    touched.add(`item:${item.id}`);
    if (!was || !is) touched.add(`app:${appKey(item.app)}`).add('members');
  }
  const common = (list: RackItem[], other: Map<string, RackItem>) =>
    list.flatMap((item) => (other.has(item.id) ? item.id : [])).join();
  if (common(base, after) !== common(theirs, before)) touched.add('order');
}

/** What is different between the copy the edits were made on and the service's copy now. */
function changedSince(base: MyRack, theirs: MyRack): Set<string> {
  const touched = new Set<string>();
  itemChanges(base, theirs, touched);
  const [before, after] = [byId(base.stopped), byId(theirs.stopped)];
  for (const one of [...base.stopped, ...theirs.stopped]) {
    const [was, is] = [before.get(one.id), after.get(one.id)];
    if (!was || !is || !sameStopped(was, is)) touched.add(`stopped:${one.id}`);
  }
  if (base.visibility !== theirs.visibility) touched.add('visibility');
  if (base.finish !== theirs.finish) touched.add('finish');
  if (describeHardware(base.hardware) !== describeHardware(theirs.hardware)) touched.add('hardware');
  const machines = byId(theirs.hardware);
  for (const { id } of base.hardware) if (!machines.has(id)) touched.add(`host:${id}`);
  return touched;
}

function touchedBy(edit: RackEdit): string[] {
  switch (edit.kind) {
    case 'add':
      return [`app:${appKey(edit.app)}`];
    case 'import':
      return edit.items.map((one) => `app:${appKey(one.app)}`);
    case 'note':
    case 'remove':
      return [`item:${edit.itemId}`];
    case 'restore':
    case 'reason':
    case 'forget':
      return [`stopped:${edit.stoppedId}`];
    case 'reorder':
      return ['order', 'members'];
    case 'place':
      return edit.places.flatMap(({ itemId, hostId }) => [`place:${itemId}`, `host:${hostId ?? ''}`]);
    case 'rack':
      return Object.keys(edit.input);
  }
}

/**
 * Whether two copies say the same in everything a person can set. Credits are
 * left out: only the service knows them until it has added the app.
 */
export function alike(a: MyRack, b: MyRack): boolean {
  const said = (rack: MyRack) =>
    JSON.stringify([
      rack.visibility,
      rack.finish,
      describeHardware(rack.hardware),
      rack.items.map((one) => [one.id, one.note, machineOf(rack.hardware, one)]),
      rack.stopped.map((one) => [one.id, one.reason, one.note, one.movedTo?.id ?? null]).sort(),
    ]);
  return said(a) === said(b);
}

/** Whether any waiting edit would write over something that changed somewhere else. */
export function collides(base: MyRack, theirs: MyRack, edits: RackEdit[]): boolean {
  const changed = changedSince(base, theirs);
  return edits.some((edit) => touchedBy(edit).some((one) => changed.has(one)));
}

/** The running app an add or an import entry names. */
export const runningAs = (rack: MyRack, { input, app }: { input: AddItem; app: AppRef }) => {
  const name = input.custom?.name.trim();
  return rack.items.find((item) =>
    name === undefined ? item.app.id === app.id : fold(item.app.name) === fold(name),
  );
};

/** Running is not enough: a note written with it must be there too. */
function alreadyThere(rack: MyRack, entry: { input: AddItem; app: AppRef }) {
  const item = runningAs(rack, entry);
  const note = entry.input.note?.trim() ?? '';
  return item !== undefined && (note === '' || item.note === note);
}

/**
 * Whether the service's copy already shows what this edit asked for. `base` is
 * the copy the edit was made on, which names what a stopped entry was.
 */
export function alreadyDone(rack: MyRack, edit: RackEdit, base: MyRack = rack): boolean {
  switch (edit.kind) {
    case 'add':
      return alreadyThere(rack, edit);
    case 'import':
      return edit.items.every((one) => alreadyThere(rack, one));
    case 'note':
      return rack.items.some((item) => item.id === edit.itemId && item.note === edit.note.trim());
    case 'remove': {
      // Taken out and added again elsewhere is still running.
      const app = base.items.find((item) => item.id === edit.itemId)?.app;
      return !rack.items.some(
        (item) => item.id === edit.itemId || (app !== undefined && appKey(item.app) === appKey(app)),
      );
    }
    case 'restore': {
      // Gone from the list and running again. Merely forgotten elsewhere is not the same.
      const app = base.stopped.find((one) => one.id === edit.stoppedId)?.app;
      return (
        !rack.stopped.some((one) => one.id === edit.stoppedId) &&
        rack.items.some((item) => app !== undefined && appKey(item.app) === appKey(app))
      );
    }
    case 'forget': {
      // Nor is it forgotten if it was stopped again elsewhere.
      const app = base.stopped.find((one) => one.id === edit.stoppedId)?.app;
      const known = new Set(base.stopped.map((one) => one.id));
      return !rack.stopped.some(
        (one) =>
          one.id === edit.stoppedId ||
          (app !== undefined && !known.has(one.id) && appKey(one.app) === appKey(app)),
      );
    }
    case 'reason': {
      const { reason, note, movedToAppId } = edit.input;
      const one = rack.stopped.find((entry) => entry.id === edit.stoppedId);
      return (
        one?.reason === reason &&
        (note === undefined || one.note === note.trim()) &&
        (movedToAppId === undefined || (one.movedTo?.id ?? null) === movedToAppId)
      );
    }
    case 'reorder':
      return rack.items.map((item) => item.id).join() === edit.itemIds.join();
    case 'place':
      return edit.places.every(({ itemId, hostId }) =>
        rack.items.some((item) => item.id === itemId && machineOf(rack.hardware, item) === hostId),
      );
    case 'rack': {
      const { visibility, finish, hardware } = edit.input;
      return (
        (visibility === undefined || rack.visibility === visibility) &&
        (finish === undefined || rack.finish === finish) &&
        (hardware === undefined || describeHardware(hardware) === describeHardware(rack.hardware))
      );
    }
  }
}
