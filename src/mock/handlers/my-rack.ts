import type { Finish } from '~/api/contract/racks';
import { describeHardware, machinesFrom } from '~/rules/machines';
import { notFound, invalidField, notAllowed, taken, unknownMachine } from '~/rules/problems';
import { token } from '~/rules/random';
import type { PersonRecord } from '../records';
import { addItem, importItems, touch, usableApp } from '../rack-edits';
import { on } from '../router';
import { screen, screenMachines } from '~/rules/screen';
import { MOST_STOPPED } from '~/rules/most';
import { store } from '../store';
import { myRackView } from '../views';

export const finishesUnlocked = (person: PersonRecord) =>
  person.invite.joined >= 1 || person.invitedBy !== null;

const needsUnlock = (finish: Finish) => finish === 'blueprint' || finish === 'oxide';

const found = <T extends { id: string }>(list: T[], id: string): T => {
  const one = list.find((entry) => entry.id === id);
  if (!one) throw notFound();
  return one;
};

const member = { access: 'member' } as const;

export const myRackRoutes = [
  on('getMyRack', member, ({ me }) => myRackView(me)),

  on('editRack', member, ({ me, body }) => {
    const { visibility, finish, hardware } = body;
    if (finish && finish !== me.rack.finish && needsUnlock(finish) && !finishesUnlocked(me)) {
      throw notAllowed();
    }
    if (hardware) screenMachines(hardware, me.rack.hardware, body.acceptPrivacyWarning);
    if (visibility) me.rack.visibility = visibility;
    if (finish) me.rack.finish = finish;
    const before = me.rack.hardware;
    if (hardware) me.rack.hardware = machinesFrom(hardware, before, () => `hw_${token(12)}`);
    if (hardware && describeHardware(hardware) !== describeHardware(before)) {
      const changes = store().hardwareChanges.get(me.handle) ?? [];
      changes.unshift({ id: `hardware-${token(12)}`, at: new Date().toISOString() });
      store().hardwareChanges.set(me.handle, changes.slice(0, 12));
    }
    touch(me);
    return myRackView(me);
  }),

  on('resetLinkKey', member, ({ me }) => {
    me.rack.linkKey = token(18);
    touch(me);
    return myRackView(me);
  }),

  on('addItem', { ...member, again: ({ me }) => myRackView(me) }, ({ me, body }) => {
    addItem(me, body);
    return myRackView(me);
  }),

  on('importItems', { ...member, again: ({ me }) => myRackView(me) }, ({ me, body }) => {
    importItems(me, body.items);
    return myRackView(me);
  }),

  on('editItem', member, ({ me, params, body }) => {
    const item = found(me.rack.items, params.id);
    screen([['note', body.note]], body.acceptPrivacyWarning);
    item.note = body.note;
    touch(me);
    return myRackView(me);
  }),

  on('removeItem', member, ({ me, params }) => {
    const item = found(me.rack.items, params.id);
    const index = me.rack.items.indexOf(item);
    me.rack.items.splice(index, 1);
    me.rack.stopped.unshift({
      id: `stp_${token(12)}`,
      app: item.app,
      reason: null,
      note: '',
      movedToAppId: null,
      stoppedAt: new Date().toISOString(),
      was: { item, index },
    });
    me.rack.stopped.splice(MOST_STOPPED);
    touch(me);
    return myRackView(me);
  }),

  on('reorderItems', member, ({ me, body }) => {
    const byId = new Map(me.rack.items.map((item) => [item.id, item]));
    const ordered = [...new Set(body.itemIds)].flatMap((id) => byId.get(id) ?? []);
    if (ordered.length !== byId.size || body.itemIds.length !== byId.size) {
      throw invalidField('itemIds', 'List every app in your homelab once.');
    }
    me.rack.items = ordered;
    touch(me);
    return myRackView(me);
  }),

  on('placeItems', member, ({ me, body }) => {
    const places = body.places.map(({ itemId, hostId }) => ({ item: found(me.rack.items, itemId), hostId }));
    const machines = new Set(me.rack.hardware.map((one) => one.id));
    if (places.some((one) => one.hostId !== null && !machines.has(one.hostId))) throw unknownMachine();
    for (const { item, hostId } of places) item.hostId = hostId;
    touch(me);
    return myRackView(me);
  }),

  on('editStopped', member, ({ me, params, body }) => {
    const stopped = found(me.rack.stopped, params.id);
    screen([['note', body.note]], body.acceptPrivacyWarning);
    const { movedToAppId } = body;
    if (movedToAppId) {
      if (!usableApp(me, movedToAppId) || movedToAppId === stopped.app.id) {
        throw invalidField('movedToAppId', 'Choose a different app that we know.');
      }
    }
    stopped.reason = body.reason;
    if (body.note !== undefined) stopped.note = body.note;
    if (movedToAppId !== undefined) stopped.movedToAppId = movedToAppId;
    touch(me);
    return myRackView(me);
  }),

  on('restoreStopped', member, ({ me, params }) => {
    const stopped = found(me.rack.stopped, params.id);
    if (me.rack.items.some((item) => item.app.id === stopped.app.id)) {
      throw taken('That app is already in your homelab.');
    }
    me.rack.items.splice(Math.min(stopped.was.index, me.rack.items.length), 0, stopped.was.item);
    me.rack.stopped.splice(me.rack.stopped.indexOf(stopped), 1);
    touch(me);
    return myRackView(me);
  }),

  on('deleteStopped', member, ({ me, params }) => {
    const stopped = found(me.rack.stopped, params.id);
    me.rack.stopped.splice(me.rack.stopped.indexOf(stopped), 1);
    touch(me);
    return myRackView(me);
  }),
];
