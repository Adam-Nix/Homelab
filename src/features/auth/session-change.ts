import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { setRequestSession } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import type { Session } from '~/api/contract/account';
import type { Output } from '~/api/contract/endpoints';
import { keys } from '~/api/queries';
import { safePath } from './safe-path';

const result = (session: Session): ApiResult<Session> => ({ data: session, etag: null, savedAt: null });

/** Takes the session from a reply, so that nothing waits to ask for it again. */
export async function keepSession(client: QueryClient, session: Session) {
  // Loaded when first needed, so that pages for visitors arrive without it.
  const { guardAccount } = await import('~/offline/private-data');
  // A different person must find nothing of the last one here, even if that session had run out.
  await guardAccount(session.person?.handle ?? null);
  // At once, so that a change sent straight afterwards already carries the token.
  setRequestSession(session);
  client.setQueryData(keys.session, result(session));
}

const visitor: Session = { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };

/**
 * Empties this device once the service has ended the session, and shows everyone
 * on the page that nobody is signed in. False if something could not be removed.
 */
export async function clearAndLeave(client: QueryClient) {
  const { clearPrivateData } = await import('~/offline/private-data');
  // Clearing the cache leaves mounted readers on the old entry, so it is kept to tell them.
  const watched = client.getQueryCache().find({ queryKey: keys.session });
  const cleared = await clearPrivateData();
  setRequestSession(visitor);
  watched?.setData(result(visitor));
  client.setQueryData(keys.session, result(visitor));
  return cleared;
}

export async function enterSession(client: QueryClient, session: Session) {
  await keepSession(client, session);
  // Whatever was answered to a visitor says nothing about what this person may see.
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== keys.session[0] });
}

/** What happens after any way of signing in. New accounts start at the first run. */
export function useEnter() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return useCallback(
    async (signed: Output<'passkeySignIn'>, next?: string | null) => {
      await enterSession(client, signed.session);
      const back = safePath(next ?? signed.next);
      // The first run keeps where they were heading, and offers it at the end.
      const first = back === '/my-homelab' ? '/welcome' : `/welcome?next=${encodeURIComponent(back)}`;
      const to = signed.isNew ? first : back;
      await navigate(to, { replace: true });
    },
    [client, navigate],
  );
}
