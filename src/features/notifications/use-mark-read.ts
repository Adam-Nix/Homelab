import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { browserApi } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import type { Session } from '~/api/contract/account';
import { keys } from '~/api/queries';

/**
 * Marks everything up to `newest` as read once the list is on a screen someone
 * can see. The list on show keeps its "New" marks until the next visit.
 */
export function useMarkRead(newest: string | undefined, anyUnread: boolean) {
  const client = useQueryClient();

  useEffect(() => {
    if (!newest || !anyUnread) return;
    let sent = false;

    const mark = async () => {
      if (sent || document.visibilityState !== 'visible') return;
      sent = true;
      try {
        await (await browserApi()).markNotificationsRead({ body: { upTo: newest } });
      } catch {
        // Nothing was asked of the person, so nothing to tell them. The next look tries again.
        sent = false;
        return;
      }
      client.setQueryData<ApiResult<Session>>(
        keys.session,
        (old) => old && { ...old, data: { ...old.data, unreadNotifications: 0 } },
      );
      await client.invalidateQueries({ queryKey: keys.notifications, refetchType: 'none' });
    };

    const look = () => void mark();
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [newest, anyUnread, client]);
}
