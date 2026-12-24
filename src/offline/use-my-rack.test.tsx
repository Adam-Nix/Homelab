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
  const { rack, waiting, edit } = useMyRack();
  return (
    <p role="status">
      {rack.items.length} apps, {waiting} waiting
      <button onClick={() => void edit({ kind: 'remove', itemId: rack.items[0]?.id ?? '' })}>Remove</button>
    </p>
  );
}

it('shows a waiting edit at once, in every component that uses the rack', async () => {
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
  const [remove] = await screen.findAllByRole('button', { name: 'Remove' });
  if (remove) await userEvent.click(remove);
  await vi.waitFor(() => {
    for (const status of screen.getAllByRole('status')) {
      expect(status).toHaveTextContent('0 apps, 1 waiting');
    }
  });
});
