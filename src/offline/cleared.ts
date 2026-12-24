import type { QueryClient } from '@tanstack/react-query';
import { keys } from '~/api/queries';
import { channel, type TabMessage } from './channel';
import { marks } from './marks';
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

/**
 * The browser's back/forward cache brings a page back exactly as it was left,
 * without asking anyone. One that showed somebody is hidden as it goes, and only
 * shown again if that account is still the one here. If not it is loaded again.
 */
export function watchForReturn(client: QueryClient): () => void {
  const root = document.documentElement;
  let left: { handle: string | undefined } | null = null;

  const leaving = ({ persisted }: PageTransitionEvent) => {
    const person = client.getQueryData<{ data: { person: { handle: string } | null } }>(keys.session);
    left = persisted && showingSomeone(client) ? { handle: person?.data.person?.handle } : null;
    if (left) root.dataset.away = '';
  };
  const back = ({ persisted }: PageTransitionEvent) => {
    if (!persisted || !left) return;
    // The marks are read at once, from storage that every tab writes to.
    if (marks.signedOut() || marks.clearPending() || !left.handle || marks.lastSeen() !== left.handle) {
      reloadPage();
      return;
    }
    delete root.dataset.away;
    // The session may also have ended somewhere this device has not heard about.
    void client.refetchQueries({ queryKey: keys.session });
  };

  window.addEventListener('pagehide', leaving);
  window.addEventListener('pageshow', back);
  return () => {
    window.removeEventListener('pagehide', leaving);
    window.removeEventListener('pageshow', back);
  };
}
