import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense } from 'react';
import type { ApiClient } from '~/api/client';
import { OfflineError } from '~/api/errors';
import { keys } from '~/api/queries';
import { resetMock } from '~/mock/store';
import { browser } from '~/mock/test-browser';
import { dropQueue } from './queue';
import { forgetStores } from './store';
import { useMyRack } from './use-my-rack';

const net = vi.hoisted(() => ({ api: null as ApiClient | null, down: false }));

vi.mock('~/api/browser-client', () => ({
  bringClient: () => undefined,
  setRequestSession: () => undefined,
  pinnedApi: () => Promise.resolve(net.api),
  browserApi: () => {
    const { api, down } = net;
    const offline = () => Promise.reject(new OfflineError('down'));
    return Promise.resolve(down && api ? { ...api, getSession: offline } : api);
  },
}));

beforeEach(async () => {
  vi.stubEnv('MOCK_DELAY', '0');
  resetMock();
  forgetStores();
  await dropQueue();
});
afterEach(() => vi.unstubAllEnvs());

function Count() {
  const { rack, waiting, edit, keptAfterReload } = useMyRack();
  return (
    <p role="status">
      {rack.items.length} apps, {waiting} waiting, {keptAfterReload ? 'kept here' : 'only in memory'}
      <button onClick={() => void edit({ kind: 'remove', itemId: rack.items[0]?.id ?? '' })}>Remove</button>
    </p>
  );
}

async function showOffline() {
  const me = browser();
  await me.join('tester');
  await me.add('jellyfin');
  net.api = me.api;
  const client = new QueryClient();
  client.setQueryData(keys.myRack, await me.api.getMyRack());
  net.down = true;
  render(
    <QueryClientProvider client={client}>
      <Suspense>
        <Count />
        <Count />
      </Suspense>
    </QueryClientProvider>,
  );
}

it('shows a waiting edit at once, in every component that uses the rack', async () => {
  await showOffline();
  const [remove] = await screen.findAllByRole('button', { name: 'Remove' });
  if (remove) await userEvent.click(remove);
  await vi.waitFor(() => {
    for (const status of screen.getAllByRole('status')) {
      expect(status).toHaveTextContent('0 apps, 1 waiting');
    }
  });
});

/** Keeps every other write waiting, as a slow disk does, until the returned function is called. */
async function holdWrites() {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open('homelab-offline');
    request.onsuccess = () => resolve(request.result);
  });
  const accounts = db.transaction('accounts', 'readwrite').objectStore('accounts');
  let held = true;
  const again = () => {
    if (held) accounts.count().onsuccess = again;
  };
  again();
  return () => {
    held = false;
    db.close();
  };
}

it('says an edit is kept on this device only once it has been written', async () => {
  await showOffline();
  const [remove] = await screen.findAllByRole('button', { name: 'Remove' });
  const release = await holdWrites();
  if (remove) await userEvent.click(remove);
  const [status] = screen.getAllByRole('status');
  await vi.waitFor(() => expect(status).toHaveTextContent('1 waiting, only in memory'));
  release();
  await vi.waitFor(() => expect(status).toHaveTextContent('1 waiting, kept here'));
});
