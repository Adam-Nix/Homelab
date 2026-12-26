/** Cases found in review. The real browser client talks to the mock through one shared cookie jar. */
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { browserApi, setRequestSession } from '~/api/browser-client';
import type { MyRack } from '~/api/contract/racks';
import { ApiError } from '~/api/errors';
import { keys } from '~/api/queries';
import { browserQueryClient } from '~/app/query-client';
import { answerFromMock } from '~/mock/service.server';
import { resetMock } from '~/mock/store';
import { browser } from '~/mock/test-browser';
import { marks } from './marks';
import { clearPrivateData, countWaiting, guardAccount } from './private-data';
import { type QueuedEdit, dropQueue, openQueue } from './queue';
import { rackChangedElsewhere } from './rack-changed';
import type { RackEdit } from './rack-edit';
import { reloadPage } from './reload';
import { keepMine, questionId } from './resolve';
import { accountStore, baseFor, forgetStores } from './store';
import { useAccountGuard } from './use-account-guard';
import { flush } from './sync';

vi.mock('./reload', () => ({ reloadPage: vi.fn() }));

const jar = new Map<string, string>();
let before: ((request: Request) => Promise<Response | null>) | null = null;
let down = false;
/** Runs once a reply exists, before the app is given it. */
let after: ((request: Request) => Promise<void>) | null = null;

async function send(request: Request) {
  if (down) throw new TypeError('down');
  const instead = before ? await before(request) : null;
  if (instead) return instead;
  if (jar.size) request.headers.set('Cookie', [...jar].map(([n, v]) => `${n}=${v}`).join('; '));
  const response = await answerFromMock(request);
  for (const header of response.headers.getSetCookie()) {
    const [name = '', value = ''] = (header.split(';')[0] ?? '').split('=');
    if (value) jar.set(name, value);
    else jar.delete(name);
  }
  if (after) await after(request);
  return response;
}

type Browser = ReturnType<typeof browser>;
type AddEdit = Extract<RackEdit, { kind: 'add' }>;
let alice: Browser;
let bob: Browser;
const client = browserQueryClient();

const add = (slug: string, note?: string): AddEdit => ({
  kind: 'add',
  input: { appId: `app_${slug}`, ...(note === undefined ? {} : { note }) },
  app: {
    id: `app_${slug}`,
    slug,
    name: slug,
    summary: '',
    category: 'media',
    cable: 'grey',
    caution: null,
  },
});

/** Another tab signs in: the cookie changes under this one. */
async function becomes(email: string) {
  const tab = browser();
  await tab.signIn(email);
  jar.clear();
  for (const [name, value] of tab.cookies) jar.set(name, value);
}
/** What the root does when the session query is read again. */
const refocus = async () => setRequestSession((await (await browserApi()).getSession()).data);

beforeEach(async () => {
  vi.stubEnv('MOCK_DELAY', '0');
  vi.stubGlobal('fetch', send);
  resetMock();
  forgetStores();
  await dropQueue();
  localStorage.clear();
  client.clear();
  jar.clear();
  before = null;
  after = null;
  down = false;
  alice = browser();
  await alice.join('alice');
  await alice.add('jellyfin');
  await alice.add('nextcloud');
  bob = browser();
  await bob.join('bobby');
  await becomes('alice@new.test');
  await refocus();
});
afterEach(() => {
  forgetStores();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const mine = async () => (await browserApi()).getMyRack();
const theirs = async () => (await alice.api.getMyRack()).data;
const names = (rack: MyRack) => rack.items.map((item) => item.app.name.toLowerCase());
const idOf = (rack: MyRack, name: string) =>
  rack.items.find((i) => i.app.name.toLowerCase() === name)?.id ?? '';
const note = (rack: MyRack, name: string, text: string): RackEdit => ({
  kind: 'note',
  itemId: idOf(rack, name),
  note: text,
});
const record = async () => (await openQueue()).read('alice');
const open = async () => ({ loaded: await mine(), store: accountStore('alice', client) });

async function write(name: string, text: string) {
  const { data, etag } = await alice.api.getMyRack();
  await alice.api.editItem({
    params: { id: idOf(data, name) },
    body: { note: text },
    ifMatch: etag ?? '',
  });
}
async function takeOut(name: string) {
  const { data, etag } = await alice.api.getMyRack();
  await alice.api.removeItem({ params: { id: idOf(data, name) }, ifMatch: etag ?? '' });
}

async function queued(...edits: RackEdit[]) {
  const opened = await open();
  down = true;
  for (const edit of edits) await opened.store.submit(edit, opened.loaded);
  down = false;
  return opened;
}

describe('A: another person signs in while edits are being sent', () => {
  it.each([false, true])('writes nothing into their rack (session read again: %s)', async (reread) => {
    const { store } = await queued(add('immich'), add('gitea'));
    let posts = 0;
    before = async (request) => {
      if (request.method === 'POST' && request.url.endsWith('/me/rack/items') && ++posts === 2) {
        before = null;
        await becomes('bobby@new.test');
        if (reread) await refocus();
      }
      return null;
    };
    await store.sync();
    expect((await bob.api.getMyRack()).data.items).toEqual([]);
    expect((await record()).edits).toHaveLength(1);
    expect(store.snapshot().signInNeeded).toBe(true);
  });

  it('sends nothing with their token, even where the versions match', async () => {
    // Alice's rack is one edit on when the second add goes: make Bob's match it.
    await bob.add('gitea');
    await bob.add('uptime-kuma');
    await bob.add('vaultwarden');
    const { store } = await queued(add('immich'), add('bazarr'));
    after = async (request) => {
      if (request.method !== 'POST' || !request.url.endsWith('/me/rack/items')) return;
      after = null;
      await becomes('bobby@new.test');
      await refocus();
    };
    await store.sync();
    expect(names((await bob.api.getMyRack()).data)).not.toContain('bazarr');
  });

  it('does not take another person’s rack as the reply to a clash', async () => {
    const { store } = await queued(add('immich'));
    await write('jellyfin', 'moved on');
    before = async (request) => {
      if (request.method === 'GET' && request.url.endsWith('/me/rack')) {
        before = null;
        await becomes('bobby@new.test');
      }
      return null;
    };
    await store.sync();
    expect((await record()).server?.rack.owner.handle).toBe('alice');
    expect(store.snapshot().signInNeeded).toBe(true);
  });

  it('does not renew a token for a different person than the one who made the request', async () => {
    // As many edits on each rack, so their versions match.
    await bob.add('gitea');
    await bob.add('uptime-kuma');
    const api = await browserApi();
    const { etag } = await api.getMyRack();
    before = async (request) => {
      if (request.method === 'POST') {
        before = null;
        await becomes('bobby@new.test');
        await refocus();
      }
      return null;
    };
    const attempt = api.addItem({ body: { appId: 'app_immich' }, ifMatch: etag ?? '' });
    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    expect(names((await bob.api.getMyRack()).data)).not.toContain('immich');
  });
});

it('B: choosing after the account changed writes nothing', async () => {
  const { store } = await queued(add('immich'));
  await becomes('bobby@new.test');
  await store.resolve('mine');
  expect((await record()).server?.rack.owner.handle).toBe('alice');
  expect((await record()).edits).toHaveLength(1);
  expect(store.snapshot().signInNeeded).toBe(true);
});

describe('C: this device was cleared', () => {
  it('refuses a late edit and leaves nothing behind', async () => {
    const { loaded } = await open();
    await clearPrivateData();
    await expect(accountStore('alice', client).submit(add('immich'), loaded)).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(await (await openQueue()).all()).toEqual([]);
  });

  it('empties and reloads another tab that was showing someone', async () => {
    function Root() {
      useAccountGuard();
      return null;
    }
    client.setQueryData(keys.myRack, await mine());
    render(
      <QueryClientProvider client={client}>
        <Root />
      </QueryClientProvider>,
    );
    const other = new BroadcastChannel('homelab-offline');
    other.postMessage({ cleared: true });
    await vi.waitFor(() => expect(reloadPage).toHaveBeenCalled());
    expect(client.getQueryData(keys.myRack)).toBeUndefined();
    other.close();
  });
});

it('D: a clear that half fails is tried again before anyone else is taken on', async () => {
  const cached = new Set(['private-pages']);
  let broken = true;
  vi.stubGlobal('caches', {
    keys: () => Promise.resolve([...cached]),
    delete: (name: string) =>
      broken ? Promise.reject(new Error('quota')) : Promise.resolve(cached.delete(name)),
  });
  await guardAccount('alice');
  await guardAccount('bobby');
  expect(localStorage.getItem('homelab:account')).toBe('alice');
  expect(await clearPrivateData()).toBe(false);
  broken = false;
  await guardAccount('bobby');
  expect([...cached]).toEqual([]);
  expect(localStorage.getItem('homelab:account')).toBe('bobby');
});

it('D: trying again does not send other tabs round in circles', async () => {
  vi.stubGlobal('caches', {
    keys: () => Promise.resolve(['private-pages']),
    delete: () => Promise.reject(new Error('quota')),
  });
  await guardAccount('alice');
  const heard: unknown[] = [];
  const other = new BroadcastChannel('homelab-offline');
  other.onmessage = ({ data }) => heard.push(data);
  await guardAccount('bobby');
  await guardAccount('bobby');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(heard).toEqual([{ cleared: true }]);
  other.close();
});

describe('E: nobody is signed in any more', () => {
  it('keeps nothing of a rack with nothing waiting', async () => {
    const { store } = await queued(add('immich'));
    await store.sync();
    await guardAccount('alice');
    client.setQueryData(keys.myRack, await mine());
    await guardAccount(null);
    expect(await (await openQueue()).all()).toEqual([]);
    expect(client.getQueryData(keys.myRack)).toBeUndefined();
  });

  it('keeps only what waiting edits need, and still sends them', async () => {
    await write('jellyfin', 'private words');
    await write('nextcloud', 'old');
    const loaded = await mine();
    await guardAccount('alice');
    await queued(note(loaded.data, 'nextcloud', 'new'));
    await guardAccount(null);
    expect(await countWaiting()).toBe(1);
    expect(JSON.stringify(await record())).not.toContain('private words');

    const store = accountStore('alice', client);
    await store.sync();
    expect((await theirs()).items.map((item) => item.note)).toEqual(['new', 'private words']);
    expect(baseFor(await mine(), await record()).rack.items[1]?.note).toBe('private words');
  });
});

describe('F: stored values that cannot be read', () => {
  it('drops an unknown edit, says so, and sends the rest', async () => {
    const { store } = await queued(add('immich'), add('gitea'));
    forgetStores();
    await (
      await openQueue()
    ).update('alice', (kept) => ({
      ...kept,
      // Written by some other version of the app.
      edits: kept.edits.map((one, i) => (i ? one : { ...one, edit: { kind: 'gone' } as never })),
    }));
    expect((await record()).refused).toHaveLength(1);
    const again = accountStore('alice', client);
    await again.sync();
    expect(store).not.toBe(again);
    expect(names(await theirs())).toEqual(['gitea', 'nextcloud', 'jellyfin']);
    expect((await record()).edits).toEqual([]);
    expect((await record()).refused[0]?.message).toMatch(/could not be read/);
  });

  it('drops an unreadable copy of the rack without breaking', async () => {
    await queued(add('immich'));
    forgetStores();
    await (
      await openQueue()
    ).update('alice', (kept) => ({
      ...kept,
      server: { etag: 'x', rack: {} as MyRack },
    }));
    const kept = await record();
    expect(kept.server).toBeNull();
    expect(kept.edits).toEqual([]);
    expect(kept.refused).toHaveLength(1);
  });
});

describe('G: the first edit was already made elsewhere', () => {
  it('still asks before writing over another change', async () => {
    const loaded = await mine();
    const { store } = await queued(
      { kind: 'remove', itemId: idOf(loaded.data, 'jellyfin') },
      note(loaded.data, 'nextcloud', 'Mine'),
    );
    await takeOut('jellyfin');
    await write('nextcloud', 'Theirs');
    await store.sync();
    expect((await theirs()).items[0]?.note).toBe('Theirs');
    expect(store.snapshot().conflict).not.toBeNull();
    expect((await record()).edits.map((one) => one.edit.kind)).toEqual(['note']);
    await store.sync();
    expect((await theirs()).items[0]?.note).toBe('Theirs');
  });
});

it('H: keeping mine gives what was shown as mine, what I never touched included', async () => {
  const loaded = await mine();
  const { store } = await queued(note(loaded.data, 'jellyfin', 'Mine'));
  await write('jellyfin', 'Theirs');
  await write('nextcloud', 'Written elsewhere');
  const now = await alice.api.getMyRack();
  await alice.api.editRack({ body: { visibility: 'private' }, ifMatch: now.etag ?? '' });
  await store.sync();
  await store.resolve('mine');
  const after = await theirs();
  // Nothing here said who may see it, so that stays as the account has it.
  expect(after.visibility).toBe('private');
  expect(after.items.map((item) => item.note)).toEqual(['', 'Mine']);
});

describe('the same question open in two tabs', () => {
  /** This tab asks, then the other one answers: it writes this to the storage they share. */
  async function answeredElsewhere() {
    const loaded = await mine();
    const { store } = await queued(note(loaded.data, 'jellyfin', 'Mine'));
    await write('jellyfin', 'Theirs');
    await store.sync();
    const { conflict, record: shown } = store.snapshot();
    if (!conflict) throw new Error('There is no question to answer.');
    await (
      await openQueue()
    ).update('alice', (kept) => ({
      ...kept,
      server: conflict,
      edits: keepMine(kept.server ?? conflict, conflict, kept.edits),
    }));
    return { store, asked: questionId(conflict, shown.edits) };
  }

  it('is closed once this tab hears of the answer', async () => {
    const { store } = await answeredElsewhere();
    expect(store.snapshot().conflict).not.toBeNull();
    store.refresh();
    await vi.waitFor(() => expect(store.snapshot().conflict).toBeNull());
  });

  it('cannot be answered over the first answer in the moment before', async () => {
    const { store, asked } = await answeredElsewhere();
    await store.resolve('theirs', asked);
    expect(store.snapshot().conflict).toBeNull();
    expect((await record()).edits.map((one) => one.chosen)).toEqual([true]);
    await store.sync();
    expect((await theirs()).items.map((item) => item.note)).toContain('Mine');
  });
});

describe('I: an app added offline with a note, and added elsewhere too', () => {
  it('puts the note on the app when it has none there', async () => {
    const { store } = await queued(add('immich', 'My long note'));
    await alice.add('immich');
    await store.sync();
    expect((await theirs()).items[0]?.note).toBe('My long note');
  });

  it('does the same for an import', async () => {
    const { store } = await queued({ kind: 'import', items: [add('immich', 'Kept'), add('gitea')] });
    await alice.add('immich');
    await store.sync();
    const after = await theirs();
    expect(names(after).slice(0, 2)).toEqual(['gitea', 'immich']);
    expect(after.items[1]?.note).toBe('Kept');
  });

  it('keeps later edits to the rest of an import', async () => {
    const { loaded, store } = await open();
    down = true;
    const done = await store.submit({ kind: 'import', items: [add('immich'), add('gitea')] }, loaded);
    await store.submit(note(done.rack, 'gitea', 'Later words'), loaded);
    down = false;
    await alice.add('immich');
    await store.sync();
    expect(store.snapshot().conflict).toBeNull();
    expect((await theirs()).items.find((item) => item.app.name === 'Gitea')?.note).toBe('Later words');
    expect((await record()).refused).toEqual([]);
  });

  it('asks when it has a different note there', async () => {
    const { store } = await queued(add('immich', 'Mine'));
    await alice.add('immich', { note: 'Theirs' });
    await store.sync();
    expect(store.snapshot().conflict).not.toBeNull();
    await store.resolve('mine');
    expect((await theirs()).items[0]?.note).toBe('Mine');
  });
});

it('J: a refused add takes its later edits with it, in one message', async () => {
  const { loaded, store } = await open();
  down = true;
  const added = await store.submit(add('immich', 'at 192.168.1.20'), loaded);
  await store.submit(note(added.rack, 'immich', 'Second'), loaded);
  const removed = await store.submit({ kind: 'remove', itemId: idOf(added.rack, 'immich') }, loaded);
  await store.submit(
    { kind: 'reason', stoppedId: removed.rack.stopped[0]?.id ?? '', input: { reason: 'other' } },
    loaded,
  );
  down = false;
  await store.sync();
  const { edits, refused } = await record();
  expect(edits).toEqual([]);
  expect(refused).toHaveLength(1);
  expect(refused[0]?.message).toContain('3 later changes');
  expect(JSON.stringify(refused[0]?.alsoDropped)).toContain('Second');
});

it('K: waits as long as it was told to, whatever prompts it', async () => {
  const { loaded, store } = await open();
  let tries = 0;
  before = (request) => {
    if (request.method !== 'POST') return Promise.resolve(null);
    tries += 1;
    const body = { type: 'x', title: 'Slow down', status: 429, retryAfterSeconds: 600 };
    return Promise.resolve(Response.json(body, { status: 429 }));
  };
  await store.submit(add('immich'), loaded);
  await store.submit(add('gitea'), loaded);
  window.dispatchEvent(new Event('online'));
  await store.sync();
  expect(tries).toBe(1);
});

/** Waiting edits, and a way to make one more arrive just before the next write to them. */
async function flushWhileAnotherIsQueued() {
  const queue = await openQueue();
  let armed = false;
  const late: QueuedEdit = {
    handle: 'alice',
    key: 'late',
    edit: { kind: 'note', itemId: idOf(await theirs(), 'nextcloud'), note: 'Late' },
    etag: '',
    createdAt: new Date().toISOString(),
  };
  after = (request) => {
    if (request.method === 'GET' && request.url.endsWith('/me/rack')) armed = true;
    return Promise.resolve();
  };
  await flush({
    handle: 'alice',
    api: await browserApi(),
    cancelled: () => false,
    confirmed: () => undefined,
    queue: {
      ...queue,
      update: async (handle, change) => {
        if (armed) {
          armed = false;
          await queue.update(handle, (kept) => ({ ...kept, edits: [...kept.edits, late] }));
        }
        return queue.update(handle, change);
      },
    },
  });
}

describe('an edit queued while a clash is being worked out', () => {
  it('survives when the first edit was already made elsewhere', async () => {
    const loaded = await mine();
    await queued({ kind: 'remove', itemId: idOf(loaded.data, 'jellyfin') });
    forgetStores();
    await takeOut('jellyfin');
    await flushWhileAnotherIsQueued();
    expect((await theirs()).items[0]?.note).toBe('Late');
  });

  it('survives when a note moves onto an app added elsewhere', async () => {
    await queued(add('immich', 'Mine'));
    forgetStores();
    await alice.add('immich');
    await flushWhileAnotherIsQueued();
    expect((await theirs()).items.map((item) => item.note)).toContain('Late');
  });
});

it('keeps only the stripped copy when a stale tab edits after the session ran out', async () => {
  await write('jellyfin', 'private words');
  const { loaded, store } = await open();
  await guardAccount('alice');
  jar.clear();
  await guardAccount(null);
  await accountStore('alice', client).submit(note(loaded.data, 'nextcloud', 'Later'), loaded);
  expect(store).toBeDefined();
  expect(await countWaiting()).toBe(1);
  expect(JSON.stringify(await record())).not.toContain('private words');
});

it('leaves the cache empty when this device is cleared while choosing', async () => {
  const { store } = await queued(add('immich'));
  after = async (request) => {
    if (request.method !== 'GET' || !request.url.endsWith('/me/rack')) return;
    after = null;
    await clearPrivateData();
  };
  await store.resolve('theirs');
  expect(client.getQueryData(keys.myRack)).toBeUndefined();
  expect(await (await openQueue()).all()).toEqual([]);
});

describe('being told to wait', () => {
  it.each(['/session', '/me/rack'])('is remembered when reading %s', async (path) => {
    const { store } = await queued(add('immich'));
    await write('jellyfin', 'moved on');
    let reads = 0;
    before = (request) => {
      if (request.method !== 'GET' || !request.url.endsWith(path)) return Promise.resolve(null);
      reads += 1;
      const body = { type: 'x', title: 'Slow down', status: 429, retryAfterSeconds: 600 };
      return Promise.resolve(Response.json(body, { status: 429 }));
    };
    await store.sync();
    await store.sync();
    expect(reads).toBe(1);
    expect((await record()).notBefore).toBeGreaterThan(Date.now() + 500_000);
  });
});

it('ends quietly when cleared while sending', async () => {
  const { store } = await queued(add('immich'));
  before = async (request) => {
    if (request.method === 'POST') {
      before = null;
      await clearPrivateData();
    }
    return null;
  };
  await expect(store.sync()).resolves.toBeUndefined();
});

it('builds the next edit on a change made elsewhere in the app', async () => {
  const { loaded, store } = await open();
  await store.submit(note(loaded.data, 'jellyfin', 'First'), loaded);
  const { etag } = await mine();
  const reply = await (await browserApi()).addItem({ body: { appId: 'app_immich' }, ifMatch: etag ?? '' });
  rackChangedElsewhere(client, reply);
  expect(client.getQueryData(keys.myRack)).toEqual(reply);
  await vi.waitFor(async () => expect((await record()).server?.etag).toBe(reply.etag));
});

describe('a page that arrives with a session in it', () => {
  function Root() {
    useAccountGuard();
    return null;
  }
  const nobody = { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };
  const arriveWithNobody = () => {
    // As hydration leaves it: an answer that nobody in this tab asked for.
    client.setQueryData(keys.session, { data: nobody, etag: null, savedAt: null });
    render(
      <QueryClientProvider client={client}>
        <Root />
      </QueryClientProvider>,
    );
  };
  const settled = () => vi.waitFor(() => expect(client.isFetching()).toBe(0));

  it('is not taken as signing out when nothing can be asked', async () => {
    marks.adopt('mara');
    down = true;
    // Failing once is enough to show what a failure does.
    client.setQueryDefaults(keys.session, { retry: false });
    arriveWithNobody();
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(marks.signedOut()).toBe(false);
  });

  it('gives way to a live answer that nobody is signed in', async () => {
    marks.adopt('mara');
    jar.clear();
    arriveWithNobody();
    await vi.waitFor(() => expect(marks.signedOut()).toBe(true));
  });
});
