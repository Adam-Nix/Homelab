import { QueryClient } from '@tanstack/react-query';
import type { ApiClient, ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { ApiError, MalformedResponseError, OfflineError } from '~/api/errors';
import { keys } from '~/api/queries';
import { resetMock } from '~/mock/store';
import { browser } from '~/mock/test-browser';
import { clearPrivateData, countWaiting, guardAccount } from './private-data';
import { dropQueue, openQueue } from './queue';
import { applyQueued, questionId } from './resolve';
import type { RackEdit } from './rack-edit';
import { type AccountStore, accountStore, baseFor, forgetStores } from './store';
import { stuckChange } from './stuck';

/** The network between the app and the mock, which the tests can cut. */
const net = vi.hoisted(() => ({
  api: null as ApiClient | null,
  down: false,
  /** The client's own code cannot be downloaded. */
  unloadable: false,
  /** The next call to this is carried out, then its reply goes missing. */
  lose: '',
  calls: [] as string[],
}));

vi.mock('~/api/browser-client', () => ({
  setRequestSession: () => undefined,
  pinnedApi: () => mocked(),
  browserApi: () => mocked(),
}));

function mocked() {
  if (net.unloadable) return Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
  return Promise.resolve(
    new Proxy({} as ApiClient, {
      get: (_, name: keyof ApiClient) =>
        name === ('then' as string)
          ? undefined
          : async (...args: unknown[]) => {
              if (net.down) throw new OfflineError('down');
              if (!net.api) throw new Error('Not signed in yet.');
              net.calls.push(name);
              // Every operation takes an input and options; the proxy only passes them on.
              const call = net.api[name] as (...all: unknown[]) => Promise<unknown>;
              const reply = await call(...args);
              if (net.lose === name) {
                net.lose = '';
                throw new OfflineError('The reply was lost.');
              }
              return reply;
            },
    }),
  );
}

type Browser = ReturnType<typeof browser>;
let me: Browser;
/** The same account on another device. */
let elsewhere: Browser;
let client: QueryClient;

beforeEach(async () => {
  vi.stubEnv('MOCK_DELAY', '0');
  resetMock();
  forgetStores();
  await dropQueue();
  localStorage.clear();
  Object.assign(net, { down: false, unloadable: false, lose: '', calls: [] });
  client = new QueryClient();
  me = browser();
  await me.join('tester');
  await me.add('jellyfin');
  await me.add('nextcloud');
  elsewhere = browser();
  await elsewhere.signIn('tester@new.test');
  net.api = me.api;
});
afterEach(() => {
  forgetStores();
  vi.unstubAllEnvs();
});

const server = async () => (await elsewhere.api.getMyRack()).data;
const names = (rack: MyRack) => rack.items.map((item) => item.app.name);
const idOf = (rack: MyRack, name: string) => rack.items.find((item) => item.app.name === name)?.id ?? '';
const add = (slug: string): RackEdit => ({
  kind: 'add',
  input: { appId: `app_${slug}` },
  app: {
    id: `app_${slug}`,
    slug,
    name: slug === 'immich' ? 'Immich' : 'Gitea',
    summary: '',
    category: 'media',
    cable: 'grey',
    caution: null,
  },
});
const note = (itemId: string, text: string): RackEdit => ({ kind: 'note', itemId, note: text });

async function open(): Promise<{ store: AccountStore; loaded: ApiResult<MyRack> }> {
  const loaded = await me.api.getMyRack();
  return { store: accountStore('tester', client), loaded };
}
const record = async () => (await openQueue()).read('tester');

/** Changes the note on one app from the other device. */
async function theyWrite(name: string, text: string) {
  const { data, etag } = await elsewhere.api.getMyRack();
  await elsewhere.api.editItem({
    params: { id: idOf(data, name) },
    body: { note: text },
    ifMatch: etag ?? '',
  });
}

describe('sending edits', () => {
  it('saves at once when online, and updates the cache', async () => {
    const { store, loaded } = await open();
    const outcome = await store.submit(add('immich'), loaded);
    expect(outcome.status).toBe('saved');
    expect(names(outcome.rack)).toEqual(['Immich', 'Nextcloud', 'Jellyfin']);
    expect(client.getQueryData<ApiResult<MyRack>>(keys.myRack)?.data.items).toHaveLength(3);
    expect((await record()).edits).toEqual([]);
  });

  it('keeps an edit made offline before the client has ever loaded', async () => {
    const { store, loaded } = await open();
    net.unloadable = true;
    expect((await store.submit(add('immich'), loaded)).status).toBe('waiting');
    net.unloadable = false;
    await store.sync();
    expect(names(await server())).toContain('Immich');
  });

  it('sends edits made in quick succession one after another', async () => {
    const { store, loaded } = await open();
    const id = idOf(loaded.data, 'Jellyfin');
    const outcomes = await Promise.all([
      store.submit(note(id, 'one'), loaded),
      store.submit(note(id, 'two'), loaded),
      store.submit(add('immich'), loaded),
    ]);
    expect(outcomes.map((one) => one.status)).toEqual(['saved', 'saved', 'saved']);
    expect((await server()).items.map((item) => item.note)).toEqual(['', '', 'two']);
  });

  it('keeps edits in order across a reload, and maps local ids when it sends them', async () => {
    const { store, loaded } = await open();
    net.down = true;
    const first = await store.submit(add('immich'), loaded);
    expect(first.status).toBe('waiting');
    const local = idOf(first.rack, 'Immich');
    expect(local).toMatch(/^local-/);
    await store.submit(note(local, 'Photos'), loaded);
    const removed = await store.submit({ kind: 'remove', itemId: local }, loaded);
    await store.submit({ kind: 'restore', stoppedId: removed.rack.stopped[0]?.id ?? '' }, loaded);

    forgetStores();
    expect((await record()).edits.map((one) => one.edit.kind)).toEqual(['add', 'note', 'remove', 'restore']);
    expect(await countWaiting()).toBe(4);

    net.down = false;
    const again = accountStore('tester', client);
    await again.sync();
    expect((await record()).edits).toEqual([]);
    const now = await server();
    expect(names(now)).toEqual(['Immich', 'Nextcloud', 'Jellyfin']);
    expect(now.items[0]?.note).toBe('Photos');

    // A screen still holding the local id keeps working.
    await again.submit(note(local, 'Later'), loaded);
    expect((await server()).items[0]?.note).toBe('Later');
  });

  it('puts an app on a machine when both were added offline', async () => {
    const { store, loaded } = await open();
    net.down = true;
    const machine = { kind: 'raspberry-pi', system: 'debian', memoryGb: null, storageTb: null } as const;
    const added = await store.submit(add('immich'), loaded);
    const hardware = [{ ...machine, id: 'hw_pi', name: 'Attic Pi' }];
    await store.submit({ kind: 'rack', input: { hardware } }, loaded);
    const places = [{ itemId: idOf(added.rack, 'Immich'), hostId: 'hw_pi' }];
    await store.submit({ kind: 'place', places }, loaded);
    // Someone writing a note elsewhere meanwhile is no reason to ask.
    await theyWrite('Jellyfin', 'Theirs');
    net.down = false;
    await store.sync();
    expect(store.snapshot().conflict).toBeNull();
    expect((await record()).edits).toEqual([]);
    const now = await server();
    expect(now.hardware).toEqual(hardware);
    expect(now.items.map((item) => item.hostId)).toEqual(['hw_pi', null, null]);
  });

  it('asks when an app was put on another machine elsewhere', async () => {
    const machine = { kind: 'nas', system: 'debian', memoryGb: null, storageTb: null } as const;
    const hardware = ['hw_a', 'hw_b'].map((id) => ({ ...machine, id }));
    await me.api.editRack({ body: { hardware }, ifMatch: await me.etag() });
    const { store, loaded } = await open();
    const itemId = idOf(loaded.data, 'Jellyfin');
    const on = (hostId: string) => [{ itemId, hostId }];
    net.down = true;
    await store.submit({ kind: 'place', places: on('hw_a') }, loaded);
    await elsewhere.api.placeItems({ body: { places: on('hw_b') }, ifMatch: loaded.etag ?? '' });
    net.down = false;
    await store.sync();
    expect(store.snapshot().conflict).not.toBeNull();
  });

  it('does not add twice when the reply is lost', async () => {
    const { store, loaded } = await open();
    net.lose = 'addItem';
    expect((await store.submit(add('immich'), loaded)).status).toBe('waiting');
    await store.sync();
    expect(names(await server())).toEqual(['Immich', 'Nextcloud', 'Jellyfin']);
    expect((await record()).edits).toEqual([]);
    expect((await record()).refused).toEqual([]);
  });

  it('asks before writing over what changed elsewhere while the reply was lost', async () => {
    const { store, loaded } = await open();
    net.lose = 'addItem';
    await store.submit(add('immich'), loaded);
    net.down = true;
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Mine'), loaded);
    await theyWrite('Jellyfin', 'Theirs');
    net.down = false;
    await store.sync();
    expect(store.snapshot().conflict?.rack.items.map((item) => item.note)).toEqual(['', '', 'Theirs']);
    expect((await server()).items[2]?.note).toBe('Theirs');
    expect((await record()).edits.map((one) => one.edit.kind)).toEqual(['note']);
    await store.resolve('mine');
    expect((await server()).items.map((item) => item.note)).toEqual(['', '', 'Mine']);
  });

  it('does not ask a second time after a choice, when only the reply was lost', async () => {
    const { store, loaded } = await open();
    net.down = true;
    const first = await store.submit(add('immich'), loaded);
    await store.submit(note(idOf(first.rack, 'Immich'), 'Photos'), loaded);
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Mine'), loaded);
    await theyWrite('Jellyfin', 'Theirs');
    net.down = false;
    await store.sync();
    expect(store.snapshot().conflict).not.toBeNull();
    net.lose = 'addItem';
    await store.resolve('mine');
    expect((await record()).edits.length).toBeGreaterThan(1);
    await store.sync();
    expect(store.snapshot().conflict).toBeNull();
    expect((await record()).edits).toEqual([]);
    expect((await server()).items.map((item) => item.note)).toEqual(['Photos', '', 'Mine']);
  });

  it('carries on after a lost reply when nothing clashes, also where the app has gone again', async () => {
    const { store, loaded } = await open();
    net.lose = 'addItem';
    const first = await store.submit(add('immich'), loaded);
    net.down = true;
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Mine'), loaded);
    await store.submit(note(idOf(first.rack, 'Immich'), 'Photos'), loaded);
    await theyWrite('Nextcloud', 'Theirs');
    net.down = false;
    await store.sync();
    expect((await record()).edits).toEqual([]);
    expect((await server()).items.map((item) => item.note)).toEqual(['Photos', 'Theirs', 'Mine']);

    net.lose = 'addItem';
    await store.submit(add('gitea'), await me.api.getMyRack());
    const { data, etag } = await elsewhere.api.getMyRack();
    await elsewhere.api.removeItem({ params: { id: idOf(data, 'Gitea') }, ifMatch: etag ?? '' });
    await store.sync();
    expect((await record()).edits).toEqual([]);
    expect(names(await server())).toEqual(['Immich', 'Nextcloud', 'Jellyfin']);
  });

  it('recognises a removal whose reply was lost', async () => {
    const { store, loaded } = await open();
    net.lose = 'removeItem';
    await store.submit({ kind: 'remove', itemId: idOf(loaded.data, 'Jellyfin') }, loaded);
    await store.sync();
    expect((await record()).edits).toEqual([]);
    expect(store.snapshot().conflict).toBeNull();
    expect((await server()).stopped).toHaveLength(1);
  });

  it('rejects a refused edit to its caller and rolls it back', async () => {
    const { store, loaded } = await open();
    const secret = note(idOf(loaded.data, 'Jellyfin'), 'server at 192.168.1.20');
    await expect(store.submit(secret, loaded)).rejects.toBeInstanceOf(ApiError);
    expect(await record()).toMatchObject({ edits: [], refused: [] });
  });

  it('drops only the refused edit when replaying, and says which in words', async () => {
    const { store, loaded } = await open();
    const id = idOf(loaded.data, 'Jellyfin');
    net.down = true;
    await store.submit(note(id, 'server at 192.168.1.20'), loaded);
    await store.submit(add('immich'), loaded);
    net.down = false;
    await store.sync();
    expect(names(await server())).toContain('Immich');
    const [refused] = store.snapshot().record.refused;
    expect(refused?.message).toMatch(/^Not saved: your note on Jellyfin\./);
    store.dismiss(refused?.key ?? '');
    await vi.waitFor(() => expect(store.snapshot().record.refused).toEqual([]));
  });

  it('keeps the queue when signed out, and sends it after the same person signs in', async () => {
    const { store, loaded } = await open();
    await me.api.signOut();
    const outcome = await store.submit(add('immich'), loaded);
    expect(outcome.status).toBe('waiting');
    expect(store.snapshot().signInNeeded).toBe(true);
    expect((await record()).edits).toHaveLength(1);

    await me.signIn('tester@new.test');
    await store.sync();
    expect(names(await server())).toContain('Immich');
  });

  it('never sends one account’s edits as another', async () => {
    const { store, loaded } = await open();
    net.down = true;
    await store.submit(add('immich'), loaded);
    const other = browser();
    await other.join('someone-else');
    net.api = other.api;
    net.down = false;
    net.calls = [];
    await store.sync();
    expect(net.calls).toEqual(['getSession']);
    expect((await record()).edits).toHaveLength(1);
    expect((await other.api.getMyRack()).data.items).toEqual([]);
    expect((await (await openQueue()).read('someone-else')).edits).toEqual([]);
  });
});

describe('when the rack changed somewhere else', () => {
  it('carries on silently when the changes do not touch each other', async () => {
    const { store, loaded } = await open();
    await theyWrite('Nextcloud', 'Theirs');
    const outcome = await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Mine'), loaded);
    expect(outcome.status).toBe('saved');
    expect((await server()).items.map((item) => item.note)).toEqual(['Theirs', 'Mine']);
  });

  async function clash() {
    const { store, loaded } = await open();
    net.down = true;
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Mine'), loaded);
    await theyWrite('Jellyfin', 'Theirs');
    await elsewhere.add('gitea');
    net.down = false;
    await store.sync();
    return { store, loaded };
  }

  it('offers both versions and sends nothing until one is chosen', async () => {
    const { store } = await clash();
    expect(store.snapshot().conflict?.rack.items.map((item) => item.note)).toEqual(['', '', 'Theirs']);
    expect((await server()).items[2]?.note).toBe('Theirs');
    expect((await record()).edits).toHaveLength(1);
  });

  it('keeps mine, which has nothing that was added elsewhere', async () => {
    const { store } = await clash();
    await store.resolve('mine');
    const now = await server();
    expect(names(now)).toEqual(['Nextcloud', 'Jellyfin']);
    expect(now.items[1]?.note).toBe('Mine');
    expect(now.stopped).toEqual([]);
    expect(store.snapshot().conflict).toBeNull();
    expect((await record()).edits).toEqual([]);
  });

  it('keeps theirs by dropping the queue', async () => {
    const { store } = await clash();
    await store.resolve('theirs');
    expect((await server()).items[2]?.note).toBe('Theirs');
    expect(store.snapshot().conflict).toBeNull();
    expect((await record()).edits).toEqual([]);
  });

  it('keeps my order, and brings back an app I wrote on that was taken out', async () => {
    const { store, loaded } = await open();
    const ids = loaded.data.items.map((item) => item.id);
    net.down = true;
    await store.submit({ kind: 'reorder', itemIds: [...ids].reverse() }, loaded);
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Keep this'), loaded);
    const { etag } = await elsewhere.api.getMyRack();
    await elsewhere.api.removeItem({ params: { id: idOf(loaded.data, 'Jellyfin') }, ifMatch: etag ?? '' });
    net.down = false;
    await store.sync();
    expect(store.snapshot().conflict).not.toBeNull();
    await store.resolve('mine');
    const now = await server();
    expect(names(now)).toEqual(['Jellyfin', 'Nextcloud']);
    expect(now.items[0]?.note).toBe('Keep this');
    expect(now.stopped).toEqual([]);
  });
});

describe('keeping this device’s version', () => {
  const theirs = async () => (await elsewhere.api.getMyRack()).data;
  async function there(change: (etag: string, rack: MyRack) => Promise<unknown>) {
    const { data, etag } = await elsewhere.api.getMyRack();
    await change(etag ?? '', data);
  }
  const takeOut = (name: string) =>
    there((ifMatch, rack) => elsewhere.api.removeItem({ params: { id: idOf(rack, name) }, ifMatch }));

  it('has back what was forgotten and re-added elsewhere, with the reason written here', async () => {
    await takeOut('Nextcloud');
    await takeOut('Jellyfin');
    const { store, loaded } = await open();
    const [jellyfin, nextcloud] = loaded.data.stopped;
    net.down = true;
    await store.submit({ kind: 'restore', stoppedId: nextcloud?.id ?? '' }, loaded);
    const input = { reason: 'found-better' as const, note: 'Words written here' };
    await store.submit({ kind: 'reason', stoppedId: jellyfin?.id ?? '', input }, loaded);
    await there((ifMatch) => elsewhere.api.deleteStopped({ params: { id: nextcloud?.id ?? '' }, ifMatch }));
    await there((ifMatch) => elsewhere.api.restoreStopped({ params: { id: jellyfin?.id ?? '' }, ifMatch }));
    net.down = false;
    await store.sync();
    await store.resolve('mine');
    const now = await theirs();
    expect(names(now)).toEqual(['Nextcloud']);
    expect(now.stopped.map((one) => [one.app.name, one.reason, one.note])).toEqual([
      ['Jellyfin', 'found-better', 'Words written here'],
    ]);
  });

  it('keeps removed what was removed here, though added again elsewhere', async () => {
    const { store, loaded } = await open();
    net.down = true;
    await store.submit({ kind: 'remove', itemId: idOf(loaded.data, 'Jellyfin') }, loaded);
    await takeOut('Jellyfin');
    await elsewhere.add('jellyfin');
    net.down = false;
    await store.sync();
    expect(store.snapshot().conflict).not.toBeNull();
    await store.resolve('mine');
    expect(names(await theirs())).toEqual(['Nextcloud']);
  });

  it('is private where this device says private, though it was changed and changed back', async () => {
    const setTo = (visibility: 'private' | 'public' | 'link') =>
      there((ifMatch) => elsewhere.api.editRack({ body: { visibility }, ifMatch }));
    await setTo('private');
    const { store, loaded } = await open();
    net.down = true;
    await store.submit({ kind: 'rack', input: { visibility: 'public' } }, loaded);
    await store.submit({ kind: 'rack', input: { visibility: 'private' } }, loaded);
    await setTo('link');
    net.down = false;
    await store.sync();
    await store.resolve('mine');
    expect((await theirs()).visibility).toBe('private');
  });

  it('asks about the true words after the session ended, and keeps them', async () => {
    await theyWrite('Nextcloud', 'Written before');
    await takeOut('Jellyfin');
    await there((ifMatch, rack) =>
      elsewhere.api.editStopped({
        params: { id: rack.stopped[0]?.id ?? '' },
        body: { reason: 'found-better', note: 'Why it went' },
        ifMatch,
      }),
    );
    await elsewhere.add('gitea');
    await theyWrite('Gitea', 'Untouched');
    const { store, loaded } = await open();
    await guardAccount('tester');
    net.down = true;
    await store.submit(note(idOf(loaded.data, 'Nextcloud'), 'Written here'), loaded);
    await guardAccount(null);
    expect(JSON.stringify(await record())).not.toMatch(/Why it went|Untouched/);
    await theyWrite('Nextcloud', 'Written elsewhere');
    await guardAccount('tester');
    net.down = false;
    const again = accountStore('tester', client);
    await again.sync();

    const reply = await me.api.getMyRack();
    const mine = applyQueued(baseFor(reply, await record()).rack, (await record()).edits);
    expect(mine.items.map((item) => item.note)).toEqual(['Untouched', 'Written here']);
    expect(mine.stopped.map((one) => one.note)).toEqual(['Why it went']);
    expect(again.snapshot().conflict).not.toBeNull();
    await again.resolve('mine');
    const now = await theirs();
    expect(now.items.map((item) => item.note)).toEqual(['Untouched', 'Written here']);
    expect(now.stopped.map((one) => [one.reason, one.note])).toEqual([['found-better', 'Why it went']]);
  });
});

describe('a choice acts only on what was shown', () => {
  const asking = (store: AccountStore) => {
    const { conflict } = store.snapshot();
    if (!conflict) throw new Error('Nothing was asked.');
    return conflict;
  };
  const theirs = async () => (await elsewhere.api.getMyRack()).data;

  async function asked() {
    const { store, loaded } = await open();
    net.down = true;
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Mine'), loaded);
    await theyWrite('Jellyfin', 'Theirs');
    net.down = false;
    await store.sync();
    return { store, loaded };
  }

  it.each(['mine', 'theirs'] as const)(
    'sends nothing and asks again when the account changed (%s)',
    async (keep) => {
      const { store } = await asked();
      const id = questionId(asking(store), store.snapshot().record.edits);
      await elsewhere.add('gitea', { note: 'Added meanwhile' });
      const before = await theirs();
      await store.resolve(keep, id);
      expect(await theirs()).toEqual(before);
      expect((await record()).edits).toHaveLength(1);
      expect(names(asking(store).rack)).toContain('Gitea');
      await store.resolve(keep);
      expect((await record()).edits).toEqual([]);
    },
  );

  it('does the same when this device has a change the question did not show', async () => {
    const { store, loaded } = await asked();
    const id = questionId(asking(store), store.snapshot().record.edits);
    net.down = true;
    await store.submit(add('immich'), loaded);
    net.down = false;
    await store.resolve('theirs', id);
    expect((await record()).edits).toHaveLength(2);
  });

  it('keeps the question, and asks to sign in, when the session has ended', async () => {
    const { store } = await asked();
    net.api = {
      ...me.api,
      getMyRack: () =>
        Promise.reject(new ApiError({ type: '/problems/unauthorised', title: 'No', status: 401 })),
    };
    await store.resolve('mine');
    expect(store.snapshot()).toMatchObject({ signInNeeded: true });
    expect(store.snapshot().conflict).not.toBeNull();
    expect((await record()).edits).toHaveLength(1);
  });

  it('asks again when something else changes while the choice is being sent', async () => {
    const { store } = await asked();
    const real = me.api;
    net.api = {
      ...real,
      editItem: async (...args) => {
        net.api = real;
        await elsewhere.add('gitea', { note: 'Third' });
        return real.editItem(...args);
      },
    };
    const before = names(await theirs());
    await store.resolve('mine');
    expect(names(await theirs())).toEqual(['Gitea', ...before]);
    expect(store.snapshot().conflict).not.toBeNull();
  });

  it('puts back an app of one’s own whose summary was accepted as looking private', async () => {
    const custom = { name: 'Probe', category: 'media' as const, summary: 'Runs at 192.168.1.20' };
    await elsewhere.api.addItem({
      body: { custom, acceptPrivacyWarning: true },
      ifMatch: (await elsewhere.api.getMyRack()).etag ?? '',
    });
    const { store, loaded } = await open();
    net.down = true;
    await store.submit(note(idOf(loaded.data, 'Probe'), 'Written here'), loaded);
    const { data, etag } = await elsewhere.api.getMyRack();
    await elsewhere.api.removeItem({ params: { id: idOf(data, 'Probe') }, ifMatch: etag ?? '' });
    net.down = false;
    await store.sync();
    await store.resolve('mine');
    expect((await record()).refused).toEqual([]);
    expect(names(await theirs())).toContain('Probe');
  });
});

describe('coming back online', () => {
  it('starts the waits between tries again, however long they had grown', async () => {
    const { store, loaded } = await open();
    net.down = true;
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'Kept'), loaded);
    for (let tries = 0; tries < 4; tries += 1) await store.sync();
    const waits = vi.spyOn(globalThis, 'setTimeout');
    // The browser says so before requests work: this try fails too.
    window.dispatchEvent(new Event('online'));
    await store.sync();
    const delays = () => waits.mock.calls.map(([, delay]) => delay).filter((delay) => (delay ?? 0) >= 2000);
    await vi.waitFor(() => expect(delays()).not.toEqual([]));
    expect(delays()[0]).toBe(2000);
    waits.mockRestore();
  });
});

describe('clearing this device', () => {
  it('removes waiting edits, private caches and the query cache, twice over', async () => {
    const names = new Set(['private-pages', 'shell-v1']);
    vi.stubGlobal('caches', {
      keys: () => Promise.resolve([...names]),
      delete: (name: string) => Promise.resolve(names.delete(name)),
    });
    const { store, loaded } = await open();
    net.down = true;
    await store.submit(add('immich'), loaded);
    const { browserQueryClient } = await import('~/app/query-client');
    browserQueryClient().setQueryData(keys.myRack, loaded);

    await clearPrivateData();
    await clearPrivateData();
    expect([...names]).toEqual(['shell-v1']);
    expect(await countWaiting()).toBe(0);
    expect(browserQueryClient().getQueryData(keys.myRack)).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('clears when a different person appears, but not when a session runs out', async () => {
    const { store, loaded } = await open();
    await guardAccount('tester');
    net.down = true;
    await store.submit(add('immich'), loaded);
    await guardAccount(null);
    await guardAccount('tester');
    expect(await countWaiting()).toBe(1);
    await guardAccount('someone-else');
    expect(await countWaiting()).toBe(0);
  });
});

/** A browser that refuses storage altogether, as some private windows do. */
function refuseStorage() {
  const refuse = () => {
    throw new DOMException('Not here.', 'SecurityError');
  };
  vi.spyOn(indexedDB, 'open').mockImplementation(refuse);
  vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(refuse);
}

describe('a device that cannot store', () => {
  afterEach(() => vi.restoreAllMocks());

  it('can still be cleared, and edited again after signing out, where storage is refused', async () => {
    await dropQueue();
    refuseStorage();
    await guardAccount('tester');
    expect(await clearPrivateData()).toBe(true);
    await guardAccount('tester');
    const { store, loaded } = await open();
    const outcome = await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'after'), loaded);
    expect(outcome.status).toBe('saved');
    vi.restoreAllMocks();
    await dropQueue();
  });

  const fillTheDisk = () =>
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('Full.', 'QuotaExceededError');
    });

  it('still sends edits while the disk is full, and keeps those it cannot send', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { store, loaded } = await open();
    const id = idOf(loaded.data, 'Jellyfin');
    fillTheDisk();
    expect((await store.submit(note(id, 'online'), loaded)).status).toBe('saved');
    expect((await server()).items.find((item) => item.id === id)?.note).toBe('online');

    net.down = true;
    const outcome = await store.submit(note(id, 'offline'), await me.api.getMyRack());
    expect(outcome.status).toBe('waiting');
    expect(store.snapshot().durable).toBe(false);
    expect(await countWaiting()).toBe(1);

    net.down = false;
    await store.sync();
    expect((await server()).items.find((item) => item.id === id)?.note).toBe('offline');
    expect(await countWaiting()).toBe(0);
  });
});

describe('a change the service keeps failing on', () => {
  /** The next saves of a note fail as the service would fail them. */
  function choke(error: Error) {
    const real = me.api;
    net.api = { ...real, editItem: () => Promise.reject(error) };
    return () => void (net.api = real);
  }
  const fault = new ApiError({ type: 'about:blank', title: 'Broken', status: 500 });

  it.each([
    ['a 500', fault],
    ['an unreadable reply', new MalformedResponseError('editItem', 'nonsense')],
  ])('counts %s, and lets the change be discarded', async (_, error) => {
    const { store, loaded } = await open();
    const id = idOf(loaded.data, 'Jellyfin');
    choke(error);
    await store.submit(note(id, 'doomed'), loaded);
    expect(stuckChange(await record())).toBeNull();
    await store.sync();
    await store.sync();
    const stuck = stuckChange(await record());
    expect(stuck?.message).toMatch(/your note on Jellyfin.*discard/);
    await store.discard(stuck?.key ?? '');
    expect((await record()).edits).toEqual([]);
  });

  it('does not count a service that could not be reached', async () => {
    const { store, loaded } = await open();
    choke(new ApiError({ type: '/problems/unavailable', title: 'Away', status: 503 }));
    await store.submit(note(idOf(loaded.data, 'Jellyfin'), 'kept'), loaded);
    await store.sync();
    await store.sync();
    await store.sync();
    expect(stuckChange(await record())).toBeNull();
    expect(await countWaiting()).toBe(1);
  });
});
