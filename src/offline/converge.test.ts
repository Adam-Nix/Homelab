import { QueryClient } from '@tanstack/react-query';
import { StopReason } from '~/api/contract/catalogue';
import type { AddItem, MyRack } from '~/api/contract/racks';
import { createRandom } from '~/rules/random';
import { resetMock } from '~/mock/store';
import { browser } from '~/mock/test-browser';
import { alreadyDone } from './compare';
import { appKey } from './identity';
import { dropQueue, openQueue } from './queue';
import { accountStore, forgetStores } from './store';
import { type AccountRecord, type EditQueue, type QueuedEdit, emptyRecord } from './queue';
import type { RackEdit } from './rack-edit';
import { applyQueued, keepMine, questionId } from './resolve';
import { flush } from './sync';

const me = vi.hoisted((): { api: unknown } => ({ api: null }));
vi.mock('~/api/browser-client', () => ({
  browserApi: () => Promise.resolve(me.api),
  pinnedApi: () => Promise.resolve(me.api),
}));

type Browser = ReturnType<typeof browser>;

const catalogue = ['jellyfin', 'immich', 'nextcloud', 'pi-hole', 'gitea', 'vaultwarden'];
const own = ['Backup script', 'Doorbell', 'Jellyfin'];

/** Random changes of every kind, each made on the rack the last one left. */
function changes(seed: number, rack: MyRack, count: number, credit: Set<string>) {
  const random = createRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;
  const words = () => pick(['', 'alpha', 'bravo', 'charlie']);

  const adding = (): RackEdit => {
    const custom = random() < 0.35;
    const slug = pick(catalogue);
    const name = pick(own);
    const summary = pick(['', 'Mine']);
    const id = custom ? `own-${name}` : `app_${slug}`;
    const app = {
      id,
      slug: custom ? null : slug,
      name: custom ? name : slug,
      summary: custom ? summary : '',
      category: 'media' as const,
      cable: 'grey' as const,
      caution: null,
    };
    const input: AddItem = custom
      ? { custom: { name, category: 'media', summary } }
      : { appId: id, ...(random() < 0.4 && credit.has(id) ? { creditedTo: 'mara' } : {}) };
    return { kind: 'add', app, input: { ...input, note: words() } };
  };

  const next = (now: MyRack): RackEdit => {
    const item = now.items.length ? pick(now.items) : null;
    const stopped = now.stopped.length ? pick(now.stopped) : null;
    const roll = Math.floor(random() * 11);
    if (roll === 1 && item) return { kind: 'note', itemId: item.id, note: words() };
    if (roll === 2 && item) return { kind: 'remove', itemId: item.id };
    if (roll === 3 && stopped && !now.items.some((one) => appKey(one.app) === appKey(stopped.app))) {
      return { kind: 'restore', stoppedId: stopped.id };
    }
    if (roll === 4 && stopped) return { kind: 'forget', stoppedId: stopped.id };
    if (roll === 5 && stopped) {
      const others = now.items.map((one) => one.app).filter((app) => appKey(app) !== appKey(stopped.app));
      const movedTo = others.length && random() < 0.6 ? pick(others) : null;
      const input = { reason: pick([null, ...StopReason.options]), note: words() };
      return {
        kind: 'reason',
        stoppedId: stopped.id,
        input: { ...input, movedToAppId: movedTo?.id ?? null },
        movedTo,
      };
    }
    if (roll === 6 && item) {
      return {
        kind: 'reorder',
        itemIds: [...now.items].sort(() => random() - 0.5).map((one) => one.id),
      };
    }
    if (roll === 7) {
      const visibility = pick(['public', 'link', 'private'] as const);
      const finish = pick(['charcoal', 'beige'] as const);
      // Some name who can see the rack and some leave it be.
      return { kind: 'rack', input: pick([{ visibility }, { finish }, { visibility, finish }]) };
    }
    if (roll === 8) {
      // The app gives every machine its id itself.
      const host = {
        id: 'hw_host',
        kind: 'mini-pc',
        system: 'debian',
        memoryGb: pick([8, 16]),
        storageTb: null,
      } as const;
      const more = ['hw_a', 'hw_b', 'hw_c'].map((id) => ({ ...host, id, name: pick(['NAS', 'Attic']) }));
      return { kind: 'rack', input: { hardware: pick([[], [host], more.slice(1), more]) } };
    }
    if (roll === 9 && item) {
      const places = now.items
        .filter((one) => one === item || random() < 0.4)
        .map((one) => ({ itemId: one.id, hostId: pick([null, ...now.hardware.map((host) => host.id)]) }));
      return { kind: 'place', places };
    }
    return adding();
  };

  const edits: QueuedEdit[] = [];
  let now = rack;
  while (edits.length < count) {
    const entry = {
      handle: rack.owner.handle,
      key: `${seed}-${edits.length}-${Math.floor(random() * 1e9)}`,
      edit: next(now),
      etag: '',
      createdAt: new Date().toISOString(),
    };
    const after = applyQueued(now, [entry]);
    // Only changes that do something: the service turns the others down.
    if (after === now) continue;
    now = after;
    edits.push(entry);
  }
  return edits;
}

/** Sends edits as the app does, and returns what the service then holds. */
async function send(who: Browser, edits: QueuedEdit[]) {
  me.api = who.api;
  const reply = await who.api.getMyRack();
  const handle = reply.data.owner.handle;
  let record: AccountRecord = {
    ...emptyRecord(handle),
    server: { rack: reply.data, etag: reply.etag ?? '' },
    edits,
  };
  const queue: EditQueue = {
    durable: true,
    read: () => Promise.resolve(record),
    update: (_, change) => Promise.resolve((record = change(record))),
    all: () => Promise.resolve([record]),
    remove: () => Promise.resolve(),
  };
  const context = { handle, queue, api: who.api, cancelled: () => false, confirmed: () => undefined };
  expect(await flush(context)).toEqual({ state: 'done' });
  expect(record.refused.map((one) => one.message)).toEqual([]);
  return (await who.api.getMyRack()).data;
}

/** Everything a person can set, as the two versions are compared. */
function shown(rack: MyRack, credits: QueuedEdit[] = []) {
  const credit = (id: string, key: string) =>
    credits
      .filter((entry) => id === `local-${entry.key}` || id.startsWith(`local-${entry.key}-`))
      .flatMap(({ edit }) => (edit.kind === 'add' && appKey(edit.app) === key ? [edit] : []))[0]?.input
      .creditedTo;
  return {
    items: rack.items.map(({ id, app, note, creditedTo, hostId }) => [
      rack.hardware.findIndex((one) => one.id === hostId),
      appKey(app),
      // A catalogue app is described by the service; only someone's own is as they said.
      app.slug === null ? [app.name, app.category, app.summary] : null,
      note,
      creditedTo?.handle ?? credit(id, appKey(app)) ?? null,
    ]),
    stopped: rack.stopped
      .map((one) =>
        JSON.stringify([appKey(one.app), one.reason, one.note, one.movedTo && appKey(one.movedTo)]),
      )
      .sort(),
    visibility: rack.visibility,
    finish: rack.finish,
    hardware: rack.hardware.map(({ id: _, ...rest }) => rest),
  };
}

beforeEach(() => vi.stubEnv('MOCK_DELAY', '0'));
afterEach(() => vi.unstubAllEnvs());

describe('keeping this device’s version', () => {
  it('leaves the service showing exactly that, whatever either side did', async () => {
    const named = { yes: 0, no: 0 };
    // 152 and 1140 once failed: two apps called Jellyfin, and a credit on an app added twice.
    for (const seed of [...Array.from({ length: 150 }, (_, at) => at + 1), 152, 1140]) {
      resetMock();
      const who = browser();
      await who.join('tester');
      const mara = browser();
      await mara.seeded('mara');
      const credit = new Set((await mara.api.getMyRack()).data.items.map((item) => item.app.id));

      const empty = (await who.api.getMyRack()).data;
      const base = await send(who, changes(seed, empty, 8, credit));
      const edits = changes(seed + 1000, base, 1 + (seed % 7), credit);
      await send(who, changes(seed + 2000, base, 1 + (seed % 9), credit));
      const theirs = await who.api.getMyRack();

      const mine = applyQueued(base, edits);
      const queue = keepMine({ rack: base, etag: '' }, { rack: theirs.data, etag: theirs.etag ?? '' }, edits);
      const outcome = await send(who, queue);
      const asked = edits.some(({ edit }) => edit.kind === 'rack' && edit.input.visibility !== undefined);
      const visibility = asked ? mine.visibility : theirs.data.visibility;
      expect(shown(outcome), `seed ${seed}`).toEqual({ ...shown(mine, edits), visibility });
      if (!asked) {
        const open = ['private', 'link', 'public'];
        expect(open.indexOf(outcome.visibility)).toBeLessThanOrEqual(open.indexOf(theirs.data.visibility));
        named.no += 1;
      } else named.yes += 1;
    }
    // Both kinds of case must have come up, or the above says little.
    expect(Math.min(named.yes, named.no)).toBeGreaterThan(20);
  }, 60_000);
});

/** `api`, with `meanwhile` happening elsewhere just before its change number `at`. */
function interrupted(api: Browser['api'], at: number, meanwhile: () => Promise<unknown>) {
  let sent = 0;
  return new Proxy(api, {
    get: (target, name: keyof Browser['api']) => {
      // Every operation takes an input and options; this only passes them on.
      const call = target[name] as (...all: unknown[]) => Promise<unknown>;
      // Only the operations; the rest (such as `then`) is not there to be called.
      if (typeof call !== 'function' || (name as string).startsWith('get')) return call;
      return async (...args: unknown[]) => {
        if (sent++ === at) await meanwhile();
        return call(...args);
      };
    },
  });
}

describe('the account changing between the question and the choice', () => {
  afterEach(() => forgetStores());

  it('is never written over: the choice asks again', async () => {
    const seen = { before: 0, during: 0 };
    for (let seed = 1; seed <= 60; seed += 1) {
      resetMock();
      forgetStores();
      await dropQueue();
      localStorage.clear();
      const who = browser();
      await who.join('tester');
      const none = new Set<string>();
      const base = await send(who, changes(seed, (await who.api.getMyRack()).data, 8, none));
      const { etag } = await who.api.getMyRack();
      const edits = changes(seed + 1000, base, 1 + (seed % 5), none).map((one) => ({
        ...one,
        etag: etag ?? '',
      }));
      await send(who, changes(seed + 2000, base, 1 + (seed % 6), none));
      const elsewhere = async (round: number) => {
        const { data } = await who.api.getMyRack();
        await send(who, changes(seed + round, data, 1, none));
        me.api = who.api;
      };

      me.api = who.api;
      await (
        await openQueue()
      ).update('tester', (record) => ({
        ...record,
        server: { rack: base, etag: etag ?? '' },
        edits,
      }));
      const store = accountStore('tester', new QueryClient());
      await store.sync();
      const asked = () => {
        const { conflict, record } = store.snapshot();
        return conflict && questionId(conflict, record.edits);
      };
      const first = asked();
      // Where the two fit together there is no question to test.
      if (!first) continue;
      const keep = seed % 4 === 0 ? 'theirs' : 'mine';

      await elsewhere(3000);
      const changed = shown((await who.api.getMyRack()).data);
      await store.resolve(keep, first);
      expect(shown((await who.api.getMyRack()).data), `seed ${seed}`).toEqual(changed);
      const second = asked();
      expect(second, `seed ${seed}`).not.toBe(first);
      seen.before += 1;
      if (!second || keep === 'theirs') continue;

      const third: { rack?: ReturnType<typeof shown>; coincided?: boolean } = {};
      me.api = interrupted(who.api, seed % 3, async () => {
        me.api = who.api;
        const { server, edits: waiting } = await (await openQueue()).read('tester');
        const [next] = waiting;
        await elsewhere(4000);
        const { data } = await who.api.getMyRack();
        third.rack = shown(data);
        // Someone doing elsewhere exactly what was about to be sent overwrites nothing.
        third.coincided = Boolean(next && server && alreadyDone(data, next.edit, server.rack));
      });
      await store.resolve(keep, second);
      if (!third.rack || third.coincided) continue;
      expect(shown((await who.api.getMyRack()).data), `seed ${seed}`).toEqual(third.rack);
      expect(asked(), `seed ${seed}`).not.toBeNull();
      seen.during += 1;
    }
    expect(Math.min(seen.before, seen.during)).toBeGreaterThan(10);
  }, 180_000);
});
