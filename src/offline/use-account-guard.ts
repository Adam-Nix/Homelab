import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { browserApi } from '~/api/browser-client';
import { queries } from '~/api/queries';
import { watchForClearing, watchForReturn } from './cleared';
import { marks } from './marks';

/**
 * Mount once, at the root. Keeps one person's data from reaching another, and
 * sends anything still waiting when the app opens.
 */
export function useAccountGuard(): void {
  const client = useQueryClient();
  const { data, isFetchedAfterMount, isError } = useQuery({
    ...queries.session(browserApi),
    // Asked again wherever the answer could matter: someone is named, or was here before.
    refetchOnMount: ({ state }) =>
      state.data?.data.person || marks.lastSeen() || marks.clearPending() ? 'always' : false,
    refetchOnReconnect: 'always',
  });
  // What a page arrives with is not an answer: the offline page is made for nobody, and a
  // saved page names whoever was here then. Nor is a saved copy. Only one asked for counts.
  const live = isFetchedAfterMount && !isError && data && !data.savedAt;
  const handle = live ? (data.data.person?.handle ?? null) : undefined;

  useEffect(() => watchForClearing(client), [client]);
  useEffect(() => watchForReturn(client), [client]);

  // What is waiting does not depend on the page's own session answer, which may be a saved
  // copy just as the connection returns. The store asks for itself before it sends, tries
  // again until it can, and listens for the connection.
  useEffect(() => {
    const last = marks.lastSeen();
    if (!last || marks.signedOut() || marks.clearPending()) return;
    void import('./store').then(({ accountStore }) => accountStore(last, client));
  }, [client]);

  // What is waiting does not depend on the page's own session answer, which may be a saved
  // copy just as the connection returns. The store asks for itself before it sends, tries
  // again until it can, and listens for the connection.
  useEffect(() => {
    const last = marks.lastSeen();
    if (!last || marks.signedOut() || marks.clearPending()) return;
    void import('./store').then(({ accountStore }) => accountStore(last, client));
  }, [client]);

  useEffect(() => {
    if (handle === undefined) return;
    // A visitor on a device that nobody has signed in on has nothing to guard.
    if (handle === null && !marks.lastSeen() && !marks.clearPending()) return;
    // Loaded when first needed, so that public pages arrive without any of it.
    void Promise.all([import('./private-data'), import('./store')]).then(
      async ([{ guardAccount }, { accountStore }]) => {
        await guardAccount(handle);
        if (handle) void accountStore(handle, client).sync();
      },
    );
  }, [handle, client]);
}
