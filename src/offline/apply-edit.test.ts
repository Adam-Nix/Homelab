import type { MyRack } from '~/api/contract/racks';
import type { AppRef } from '~/api/contract/catalogue';
import { resetMock } from '~/mock/store';
import { browser } from '~/mock/test-browser';
import { applyEdit, idsFor } from './apply-edit';
import type { RackEdit } from './rack-edit';

const now = new Date('2026-03-01T12:00:00.000Z');
const app = (slug: string, name = slug): AppRef => ({
  id: `app_${slug}`,
  slug,
  name,
  summary: '',
  category: 'media',
  cable: 'grey',
  caution: null,
});
const add = (slug: string, note?: string): Extract<RackEdit, { kind: 'add' }> => ({
  kind: 'add',
  input: { appId: `app_${slug}`, note },
  app: app(slug),
});

const empty: MyRack = {
  owner: { handle: 'ada', displayName: 'Ada', sample: false, bio: '', joinedAt: now.toISOString() },
  visibility: 'public',
  finish: 'charcoal',
  hardware: [],
  items: [],
  stopped: [],
  changes: [],
  followers: 0,
  updatedAt: now.toISOString(),
  viewer: {
    isOwner: true,
    isFollowing: false,
    isMuted: false,
    isBlocked: false,
    wantedAppIds: ['app_one'],
    ownAppIds: [],
  },
  linkKey: 'key',
};

const run = (edits: RackEdit[], from = empty) =>
  edits.reduce((rack, edit, index) => applyEdit(rack, edit, now, idsFor(`k${index}`)), from);
const names = (rack: MyRack) => rack.items.map((item) => item.app.name);
const two = () => run([add('one'), add('two')]);
const idOf = (rack: MyRack, name: string) => rack.items.find((item) => item.app.name === name)?.id ?? '';

describe('applyEdit', () => {
  it('adds on top with a local id, and no longer wants the app', () => {
    const rack = two();
    expect(names(rack)).toEqual(['two', 'one']);
    expect(rack.items.every((item) => item.id.startsWith('local-'))).toBe(true);
    expect(rack.viewer).toMatchObject({ wantedAppIds: [], ownAppIds: ['app_two', 'app_one'] });
    expect(applyEdit(rack, add('one'), now)).toBe(rack);
    expect(applyEdit(empty, add('one'), now).items[0]?.id).toMatch(/^local-[0-9a-f-]{36}$/);
  });

  it('imports in the order given, leaving out what is there or repeated', () => {
    const items = ['three', 'one', 'four', 'three'].map((slug) => add(slug));
    expect(names(run([{ kind: 'import', items }], two()))).toEqual(['three', 'four', 'two', 'one']);
  });

  it('trims notes', () => {
    const rack = two();
    const next = applyEdit(rack, { kind: 'note', itemId: idOf(rack, 'one'), note: '  Mine  ' }, now);
    expect(next.items[1]?.note).toBe('Mine');
  });

  it('moves a removed app to stopped, and restores it to its old place', () => {
    const rack = run([add('one'), add('two'), add('three')]);
    const removed = applyEdit(rack, { kind: 'remove', itemId: idOf(rack, 'two') }, now);
    expect(names(removed)).toEqual(['three', 'one']);
    expect(removed.stopped[0]).toMatchObject({ reason: null, note: '' });
    const back = applyEdit(removed, { kind: 'restore', stoppedId: removed.stopped[0]?.id ?? '' }, now);
    expect(back.items).toEqual(rack.items);
    expect(back.stopped).toEqual([]);
  });

  it('puts an app removed elsewhere at the bottom when its old place is unknown', () => {
    const stopped = {
      id: 'stp_1',
      app: app('gone'),
      reason: null,
      note: '',
      movedTo: null,
      stoppedAt: now.toISOString(),
    };
    const back = applyEdit({ ...two(), stopped: [stopped] }, { kind: 'restore', stoppedId: 'stp_1' }, now);
    expect(names(back)).toEqual(['two', 'one', 'gone']);
  });

  it('records a reason and where someone moved, then forgets it', () => {
    const rack = two();
    const removed = applyEdit(rack, { kind: 'remove', itemId: idOf(rack, 'one') }, now);
    const stoppedId = removed.stopped[0]?.id ?? '';
    const reasoned = applyEdit(
      removed,
      {
        kind: 'reason',
        stoppedId,
        input: { reason: 'found-better', note: ' Easier ', movedToAppId: 'app_new' },
        movedTo: app('new'),
      },
      now,
    );
    expect(reasoned.stopped[0]).toMatchObject({
      reason: 'found-better',
      note: 'Easier',
      movedTo: app('new'),
    });
    expect(applyEdit(reasoned, { kind: 'forget', stoppedId }, now).stopped).toEqual([]);
  });

  it('drops the stopped entry when the app is added again', () => {
    const rack = two();
    const removed = applyEdit(rack, { kind: 'remove', itemId: idOf(rack, 'one') }, now);
    expect(applyEdit(removed, add('one'), now).stopped).toEqual([]);
  });

  it('reorders only when every app is listed once', () => {
    const rack = two();
    const ids = rack.items.map((item) => item.id);
    expect(names(applyEdit(rack, { kind: 'reorder', itemIds: [...ids].reverse() }, now))).toEqual([
      'one',
      'two',
    ]);
    expect(applyEdit(rack, { kind: 'reorder', itemIds: ids.slice(1) }, now)).toBe(rack);
  });

  it('changes settings, and notes a hardware change once', () => {
    const hardware = [{ kind: 'nas' as const, system: 'debian' as const, memoryGb: 8, storageTb: 4 }];
    const next = run([{ kind: 'rack', input: { finish: 'beige', visibility: 'link', hardware } }]);
    expect(next).toMatchObject({ finish: 'beige', visibility: 'link' });
    expect(next.changes.map((one) => one.kind)).toEqual(['hardware']);
    expect(run([{ kind: 'rack', input: { hardware } }], next).changes).toHaveLength(1);
  });

  it('keeps the newest twelve changes', () => {
    const rack = run(Array.from({ length: 15 }, (_, index) => add(`n${index}`)));
    expect(rack.changes).toHaveLength(12);
  });

  it.each<RackEdit>([
    { kind: 'note', itemId: 'nope', note: 'x' },
    { kind: 'remove', itemId: 'nope' },
    { kind: 'restore', stoppedId: 'nope' },
    { kind: 'reason', stoppedId: 'nope', input: { reason: null } },
    { kind: 'forget', stoppedId: 'nope' },
  ])('does nothing for an unknown id ($kind)', (edit) => {
    const rack = two();
    expect(applyEdit(rack, edit, now)).toBe(rack);
  });
});

describe('applyEdit and the service', () => {
  beforeEach(() => {
    vi.stubEnv('MOCK_DELAY', '0');
    vi.useFakeTimers({ toFake: ['Date'], now });
    resetMock();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const visible = (rack: MyRack) => ({
    items: rack.items.map((item) => [
      item.app.name,
      item.note,
      rack.hardware.findIndex((one) => one.id === item.hostId),
    ]),
    stopped: rack.stopped.map((one) => [one.app.name, one.reason, one.note, one.movedTo?.name]),
    changes: rack.changes.map((one) => [one.kind, one.app?.name]),
    hardware: rack.hardware.map(({ id: _, ...rest }) => rest),
    settings: [rack.finish, rack.visibility, rack.viewer.ownAppIds.length],
  });

  /** A repeatable stream of numbers, so a failure can be run again. */
  function dice(seed: number) {
    let state = seed;
    return (sides: number) => {
      state = (state * 48271) % 2147483647;
      return state % sides;
    };
  }

  it.each([1, 7, 42, 99, 1234, 5555])('agree through a random run of edits (seed %i)', async (seed) => {
    const roll = dice(seed);
    const me = browser();
    await me.join(`rand${seed}`);
    const { api } = me;
    const catalogue = (await api.listApps({ query: { limit: 60 } })).data.items.slice(0, 7);
    const pick = <T>(list: T[]) => list[roll(list.length)];
    const anApp = (): Extract<RackEdit, { kind: 'add' }> => {
      const found = pick(catalogue);
      if (!found) throw new Error('No catalogue.');
      if (roll(4) === 0) {
        const name = pick(['My script', 'my Script', 'Other tool', found.name]) ?? '';
        return {
          kind: 'add',
          input: { custom: { name, category: 'media' } },
          app: { ...app('x', name), slug: null },
        };
      }
      return { kind: 'add', input: { appId: found.id, note: pick(['', ' Good ']) }, app: found };
    };

    let server = (await api.getMyRack()).data;
    let local = server;
    let etag = await me.etag();

    for (let step = 0; step < 60; step += 1) {
      vi.advanceTimersByTime(1000);
      const item = roll(server.items.length || 1);
      const gone = roll(server.stopped.length || 1);
      /** The same choice, naming the ids of whichever copy is given. */
      const kind = roll(10);
      const added = [anApp(), anApp(), anApp()];
      const movedTo = pick(catalogue) ?? null;
      const order = server.items.map((_, index) => index);
      if (order.length > 1) order.push(...order.splice(roll(order.length), 1));
      const settings = pick<Extract<RackEdit, { kind: 'rack' }>['input']>([
        { finish: 'beige' },
        { visibility: 'private' },
        { hardware: [{ kind: 'nas', system: 'debian', memoryGb: roll(3) + 1, storageTb: null }] },
        {
          hardware: ['one', 'two', 'three'].slice(roll(3)).map((id) => ({
            id: `hw_${id}`,
            kind: 'nas' as const,
            system: 'debian' as const,
            memoryGb: null,
            storageTb: null,
            name: pick([undefined, 'NAS', ' Attic ']),
          })),
        },
      ]);
      const machine = roll(3);
      const note = pick(['', 'Runs well', '  spaced  ']) ?? '';
      const build = (rack: MyRack): RackEdit | null => {
        const itemId = rack.items[item]?.id;
        const stoppedId = rack.stopped[gone]?.id;
        switch (kind) {
          case 0:
            return added[0] ?? null;
          case 1:
            return { kind: 'import', items: added };
          case 2:
            return itemId ? { kind: 'note', itemId, note } : null;
          case 3:
            return itemId ? { kind: 'remove', itemId } : null;
          case 4:
            return stoppedId ? { kind: 'restore', stoppedId } : null;
          case 5:
            return stoppedId && movedTo && movedTo.id !== rack.stopped[gone]?.app.id
              ? {
                  kind: 'reason',
                  stoppedId,
                  input: { reason: 'found-better', note, movedToAppId: movedTo.id },
                  movedTo,
                }
              : null;
          case 6:
            return stoppedId ? { kind: 'forget', stoppedId } : null;
          case 7:
            return { kind: 'reorder', itemIds: order.flatMap((index) => rack.items[index]?.id ?? []) };
          case 8:
            return itemId
              ? { kind: 'place', places: [{ itemId, hostId: rack.hardware[machine]?.id ?? null }] }
              : null;
          default:
            return settings ? { kind: 'rack', input: settings } : null;
        }
      };
      const real = build(server);
      const predicted = build(local);
      if (!real || !predicted) continue;

      const before = local;
      local = applyEdit(local, predicted, new Date());
      const send = {
        add: () => real.kind === 'add' && api.addItem({ body: real.input, ifMatch: etag }),
        import: () =>
          real.kind === 'import' &&
          api.importItems({ body: { items: real.items.map((one) => one.input) }, ifMatch: etag }),
        note: () =>
          real.kind === 'note' &&
          api.editItem({ params: { id: real.itemId }, body: { note: real.note }, ifMatch: etag }),
        remove: () =>
          real.kind === 'remove' && api.removeItem({ params: { id: real.itemId }, ifMatch: etag }),
        restore: () =>
          real.kind === 'restore' && api.restoreStopped({ params: { id: real.stoppedId }, ifMatch: etag }),
        reason: () =>
          real.kind === 'reason' &&
          api.editStopped({ params: { id: real.stoppedId }, body: real.input, ifMatch: etag }),
        forget: () =>
          real.kind === 'forget' && api.deleteStopped({ params: { id: real.stoppedId }, ifMatch: etag }),
        reorder: () =>
          real.kind === 'reorder' && api.reorderItems({ body: { itemIds: real.itemIds }, ifMatch: etag }),
        place: () =>
          real.kind === 'place' && api.placeItems({ body: { places: real.places }, ifMatch: etag }),
        rack: () => real.kind === 'rack' && api.editRack({ body: real.input, ifMatch: etag }),
      }[real.kind];
      try {
        const reply = await send();
        if (!reply) throw new Error('Nothing was sent.');
        server = reply.data;
        etag = reply.etag ?? '';
      } catch (error) {
        // A refusal by the service must be a change the prediction did not make either.
        expect(local, String(error)).toBe(before);
      }
      expect(visible(local), `step ${step}: ${real.kind}`).toEqual(visible(server));
    }
  });
});
