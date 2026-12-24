// The default jsdom environment: the shared test setup needs `window`.
import { ApiError } from '~/api/errors';
import { resetMock, store } from './store';
import { browser } from './test-browser';

/** The rule: you only see a person's name while you could open their public rack. */
beforeEach(() => {
  vi.stubEnv('MOCK_DELAY', '0');
  resetMock();
});
afterEach(() => vi.unstubAllEnvs());

type Browser = ReturnType<typeof browser>;

async function pair() {
  const owner = browser();
  await owner.join('shy');
  const viewer = browser();
  await viewer.join('viewer');
  return { owner, viewer };
}

const become = async (person: Browser, visibility: 'public' | 'link' | 'private') =>
  person.api.editRack({ body: { visibility }, ifMatch: await person.etag() });

const unseen = [
  ['private', (owner: Browser) => become(owner, 'private')],
  ['link-only', (owner: Browser) => become(owner, 'link')],
  [
    'hidden by a moderator',
    () => {
      const record = store().people.get('shy');
      if (record) record.rack.hiddenByModerator = true;
      return Promise.resolve();
    },
  ],
] as const;

describe.each(unseen)('someone whose rack is %s', (_, disappear) => {
  it('leaves the following list and the export, and the follow is kept', async () => {
    const { owner, viewer } = await pair();
    await viewer.api.followPerson({ params: { handle: 'shy' } });
    await owner.api.editSettings({ body: { displayName: 'New Name' } });
    await disappear(owner);

    expect((await viewer.api.getFollowing()).data.people).toEqual([]);
    expect((await viewer.api.exportAccount()).data.following.people).toEqual([]);
    expect((await viewer.api.getRoundup()).data.people).toEqual([]);
    expect(store().people.get('viewer')?.followsPeople).toEqual(['shy']);
  });

  it('leaves notifications, the unread count and the export', async () => {
    const { owner, viewer } = await pair();
    await owner.api.followPerson({ params: { handle: 'viewer' } });
    await disappear(owner);

    expect((await viewer.api.listNotifications()).data.items).toEqual([]);
    expect((await viewer.api.exportAccount()).data.notifications).toEqual([]);
    expect((await viewer.refreshSession()).unreadNotifications).toBe(0);
  });
});

it('brings the name back when the rack is public again', async () => {
  const { owner, viewer } = await pair();
  await viewer.api.followPerson({ params: { handle: 'shy' } });
  await owner.api.followPerson({ params: { handle: 'viewer' } });
  await become(owner, 'private');
  await become(owner, 'public');
  expect((await viewer.api.getFollowing()).data.people.map((one) => one.handle)).toEqual(['shy']);
  expect((await viewer.api.listNotifications()).data.items).toHaveLength(1);
});

it('does not count a hidden person among the others', async () => {
  const { owner, viewer } = await pair();
  const others = ['ann', 'ben', 'cat'];
  await owner.api.followPerson({ params: { handle: 'viewer' } });
  for (const handle of others) {
    const one = browser();
    await one.join(handle);
    await one.api.followPerson({ params: { handle: 'viewer' } });
  }
  await become(owner, 'private');
  const [entry] = (await viewer.api.listNotifications()).data.items;
  expect(entry?.people.map((one) => one.handle)).toEqual([...others].reverse());
  expect(entry?.othersCount).toBe(0);
});

it('drops a credit when the source goes private, even for the person who gave it', async () => {
  const { owner, viewer } = await pair();
  await owner.add('jellyfin');
  await viewer.add('jellyfin', { creditedTo: 'shy' });
  expect((await viewer.api.getMyRack()).data.items[0]?.creditedTo?.handle).toBe('shy');
  await become(owner, 'private');
  expect((await viewer.api.getMyRack()).data.items[0]?.creditedTo).toBeNull();
  expect((await viewer.api.exportAccount()).data.rack.items[0]?.creditedTo).toBeNull();
});

it('keeps your own blocks and mutes, under the handle alone, so they can be undone', async () => {
  const { owner, viewer } = await pair();
  await viewer.api.blockPerson({ params: { handle: 'shy' } });
  await viewer.api.mutePerson({ params: { handle: 'shy' } });
  await owner.api.editSettings({ body: { displayName: 'New Name' } });
  await become(owner, 'private');

  const nameless = [{ handle: 'shy', displayName: 'shy', sample: false }];
  expect((await viewer.api.getHiddenPeople()).data).toEqual({ blocked: nameless, muted: nameless });
  expect((await viewer.api.exportAccount()).data.hidden.blocked).toEqual(nameless);
  expect((await viewer.api.unblockPerson({ params: { handle: 'shy' } })).data.blocked).toEqual([]);
});

it('does not name the sender of an invite to someone they blocked', async () => {
  const { owner, viewer } = await pair();
  const { code } = (await owner.api.getInvite()).data;
  await owner.api.blockPerson({ params: { handle: 'viewer' } });
  const refused = await viewer.api.previewInvite({ params: { code } }).catch((error: unknown) => error);
  expect(refused).toBeInstanceOf(ApiError);
  expect((await browser().api.previewInvite({ params: { code } })).data.from.handle).toBe('shy');
});

it('groups the sample history as it groups what happens now', () => {
  for (const person of store().people.values()) {
    const groups = person.notifications.map((one) => `${one.kind} ${one.appId ?? ''} ${one.at}`);
    for (const one of person.notifications) {
      const close = person.notifications.filter(
        (other) =>
          other.kind === one.kind &&
          other.appId === one.appId &&
          Math.abs(Date.parse(other.at) - Date.parse(one.at)) < 7 * 86_400_000,
      );
      expect(close, `${person.handle}: ${groups.join(', ')}`).toHaveLength(1);
    }
  }
});
