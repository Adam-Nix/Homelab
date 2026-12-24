import { QueryClient } from '@tanstack/react-query';
import { keys } from '~/api/queries';
import { setRequestSession } from '~/api/browser-client';
import { clearPrivateData } from '~/offline/private-data';
import { enterSession } from './session-change';

vi.mock('~/api/browser-client', () => ({ setRequestSession: vi.fn() }));
vi.mock('~/offline/private-data', () => ({ clearPrivateData: vi.fn(() => Promise.resolve()) }));

const session = (handle: string) => ({
  person: { handle, displayName: handle, sample: false },
  role: 'member' as const,
  csrfToken: `token-${handle}`,
  unreadNotifications: 0,
});

describe('enterSession', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps the new session and drops what a visitor was told', async () => {
    const client = new QueryClient();
    client.setQueryData(keys.rack('mara'), { data: 'visitor view' });
    await enterSession(client, session('ada'));
    expect(client.getQueryData(keys.session)).toMatchObject({ data: { csrfToken: 'token-ada' } });
    expect(client.getQueryData(keys.rack('mara'))).toBeUndefined();
    expect(setRequestSession).toHaveBeenCalledWith(session('ada'));
    expect(clearPrivateData).not.toHaveBeenCalled();
  });

  it('clears the device when a different person signs in', async () => {
    const client = new QueryClient();
    await enterSession(client, session('ada'));
    await enterSession(client, session('mara'));
    expect(clearPrivateData).toHaveBeenCalledOnce();
  });

  it('leaves waiting edits alone when the same person signs in again', async () => {
    const client = new QueryClient();
    await enterSession(client, session('ada'));
    await enterSession(client, session('ada'));
    expect(clearPrivateData).not.toHaveBeenCalled();
  });
});
