import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { setRequestSession } from '~/api/browser-client';
import { keys } from '~/api/queries';
import { browserQueryClient } from '~/app/query-client';
import { clearPrivateData, countWaiting } from '~/offline/private-data';
import { readDraft, readHeldDraft, saveDraft, saveHeldDraft } from '../draft/draft-rack';
import { marks } from '~/offline/marks';
import { openQueue } from '~/offline/queue';
import { clearAndLeave, enterSession } from './session-change';

vi.mock('~/api/browser-client', () => ({
  setRequestSession: vi.fn(),
  browserApi: vi.fn(),
  pinnedApi: vi.fn(),
}));

const session = (handle: string | null) => ({
  person: handle ? { handle, displayName: handle, sample: false } : null,
  role: handle ? ('member' as const) : ('visitor' as const),
  csrfToken: handle ? `token-${handle}` : '',
  unreadNotifications: 0,
});

const at = '2026-01-01T10:00:00Z';

/** A change to mara's rack that only this device has. */
async function leaveWaiting() {
  marks.adopt('mara');
  await (
    await openQueue()
  ).update('mara', (record) => ({
    ...record,
    // Edits are only kept beside the copy of the rack they were made on.
    server: {
      etag: '"1"',
      rack: {
        owner: { handle: 'mara', displayName: 'Mara', sample: true, bio: '', joinedAt: at },
        visibility: 'public',
        finish: 'charcoal',
        hardware: [],
        items: [],
        stopped: [],
        changes: [],
        followers: 0,
        updatedAt: at,
        viewer: {
          isOwner: true,
          isFollowing: false,
          isMuted: false,
          isBlocked: false,
          wantedAppIds: [],
          ownAppIds: [],
        },
        linkKey: 'link-key',
      },
    },
    edits: [
      {
        handle: 'mara',
        key: 'one',
        edit: { kind: 'remove', itemId: 'item' },
        etag: '"1"',
        createdAt: at,
      },
    ],
  }));
}

describe('changing who is signed in', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    await (await openQueue()).remove('mara');
  });

  it('keeps the new session and drops what a visitor was told', async () => {
    const client = new QueryClient();
    client.setQueryData(keys.rack('mara'), { data: 'visitor view' });
    await enterSession(client, session('ada'));
    expect(client.getQueryData(keys.session)).toMatchObject({ data: { csrfToken: 'token-ada' } });
    expect(client.getQueryData(keys.rack('mara'))).toBeUndefined();
    expect(setRequestSession).toHaveBeenCalledWith(session('ada'));
  });

  it('notices a different person after a session has run out', async () => {
    await leaveWaiting();
    expect(await countWaiting()).toBe(1);
    const client = new QueryClient();
    // What an expired session looks like: the service says nobody is here.
    client.setQueryData(keys.session, { data: session(null) });
    await enterSession(client, session('ada'));
    expect(await countWaiting()).toBe(0);
    expect(marks.lastSeen()).toBe('ada');
  });

  it('keeps waiting changes for the same person after their session ran out', async () => {
    await leaveWaiting();
    await enterSession(new QueryClient(), session('mara'));
    expect(await countWaiting()).toBe(1);
  });

  const picked = { finish: 'charcoal' as const, items: [] };

  it('drops the last person’s held draft when another arrives, not a visitor’s own', async () => {
    marks.adopt('mara');
    saveHeldDraft({ ...picked, owner: 'mara' });
    saveDraft(picked);
    await enterSession(new QueryClient(), session('ada'));
    expect(readHeldDraft('mara')).toBeNull();
    expect(readDraft()).not.toBeNull();
  });

  it('empties both drafts with the rest of the device', async () => {
    saveHeldDraft({ ...picked, owner: 'mara' });
    saveDraft(picked);
    await clearPrivateData();
    expect(readDraft()).toBeNull();
    expect(readHeldDraft('mara')).toBeNull();
  });

  it('clears the device, then shows mounted readers a visitor', async () => {
    await leaveWaiting();
    const client = browserQueryClient();
    client.setQueryData(keys.session, { data: session('mara') });
    const seen: unknown[] = [];
    const stop = new QueryObserver<{ data: unknown }>(client, {
      queryKey: keys.session,
      enabled: false,
    }).subscribe((result) => seen.push(result.data?.data));
    expect(await clearAndLeave(client)).toBe(true);
    await vi.waitFor(() => expect(seen.at(-1)).toEqual(session(null)));
    expect(client.getQueryData(keys.session)).toMatchObject({ data: { person: null } });
    expect(await countWaiting()).toBe(0);
    stop();
  });
});
