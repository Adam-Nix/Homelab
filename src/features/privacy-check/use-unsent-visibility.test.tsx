import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { keys } from '~/api/queries';
import { resetMock } from '~/mock/store';
import { browser } from '~/mock/test-browser';
import { dropQueue } from '~/offline/queue';
import { accountStore, forgetStores } from '~/offline/store';
import { useUnsentVisibility } from './use-unsent-visibility';

/** `hang` leaves every request unanswered, as a very slow line does. */
const net = vi.hoisted((): { api: unknown; hang: boolean } => ({ api: null, hang: false }));
vi.mock('~/api/browser-client', () => ({
  browserApi: () => Promise.resolve(net.api),
  pinnedApi: () => Promise.resolve(net.api),
}));

afterEach(() => {
  forgetStores();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function change(offline: boolean) {
  vi.stubEnv('MOCK_DELAY', '0');
  resetMock();
  forgetStores();
  await dropQueue();
  localStorage.clear();
  const me = browser();
  await me.join('tester');
  const loaded = await me.api.getMyRack();
  const client = new QueryClient();
  client.setQueryData(keys.myRack, loaded);
  net.api = { ...me.api, getSession: net.hang ? () => new Promise(() => undefined) : me.api.getSession };
  if (offline) vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const view = renderHook(() => useUnsentVisibility(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const store = accountStore('tester', client);
  act(() => void store.submit({ kind: 'rack', input: { visibility: 'private' } }, loaded));
  await waitFor(() => expect(view.result.current).not.toBeNull());
  return view;
}

describe('a change to who can see the rack', () => {
  it('is not spoken of while it is on its way, until a second has passed', async () => {
    net.hang = true;
    const view = await change(false);
    expect(view.result.current?.told).toBe(false);
    await waitFor(() => expect(view.result.current?.told).toBe(true), { timeout: 2000 });
  });

  it('is spoken of as soon as a try has ended without an answer', async () => {
    net.hang = false;
    const view = await change(true);
    await waitFor(() => expect(view.result.current?.told).toBe(true), { timeout: 500 });
  });
});
