import type { QueryClient } from '@tanstack/react-query';
import { keys } from '~/api/queries';
import { channel, type TabMessage } from './channel';
import { reloadPage } from './reload';

const showingSomeone = (client: QueryClient) =>
  Boolean(client.getQueryData<{ data: { person: unknown } }>(keys.session)?.data.person) ||
  client
    .getQueryCache()
    .findAll({ queryKey: ['me'] })
    .some((query) => query.state.data !== undefined);

/** Another tab cleared this device: drop what this one holds, and stop showing it. */
export function watchForClearing(client: QueryClient): () => void {
  const listener = ({ data }: MessageEvent<TabMessage>) => {
    if (!data.cleared) return;
    const reload = showingSomeone(client);
    // Loaded only if needed: a tab without the store has nothing in it to forget.
    void import('./store').then(({ forgetStores }) => {
      forgetStores();
      client.clear();
      if (reload) reloadPage();
    });
  };
  channel?.addEventListener('message', listener);
  return () => channel?.removeEventListener('message', listener);
}
