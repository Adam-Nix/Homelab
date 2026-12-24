import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { browserApi } from '~/api/browser-client';
import { queries } from '~/api/queries';
import { watchForClearing } from './cleared';

/**
 * Mount once, at the root. Keeps one person's data from reaching another, and
 * sends anything still waiting when the app opens.
 */
export function useAccountGuard(): void {
  const client = useQueryClient();
  const { data } = useQuery(queries.session(browserApi));
  // A saved copy may name whoever was here before, so only a live answer counts.
  const handle = data && !data.savedAt ? (data.data.person?.handle ?? null) : undefined;

  useEffect(() => watchForClearing(client), [client]);

  useEffect(() => {
    if (handle === undefined) return;
    // Loaded when first needed, so that public pages arrive without any of it.
    void Promise.all([import('./private-data'), import('./store')]).then(
      async ([{ guardAccount }, { accountStore }]) => {
        await guardAccount(handle);
        if (handle) void accountStore(handle, client).sync();
      },
    );
  }, [handle, client]);
}
