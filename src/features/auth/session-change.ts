import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { setRequestSession } from '~/api/browser-client';
import type { ApiResult } from '~/api/client';
import type { Session } from '~/api/contract/account';
import type { Output } from '~/api/contract/endpoints';
import { keys } from '~/api/queries';
import { clearPrivateData } from '~/offline/private-data';
import { safePath } from './safe-path';

/** Takes the session from a reply, so that nothing waits to ask for it again. */
export async function keepSession(client: QueryClient, session: Session) {
  const before = client.getQueryData<ApiResult<Session>>(keys.session)?.data.person?.handle;
  // A different person must find nothing of the last one on this device.
  if (before && before !== session.person?.handle) await clearPrivateData();
  // At once, so that a change sent straight afterwards already carries the token.
  setRequestSession(session);
  client.setQueryData<ApiResult<Session>>(keys.session, { data: session, etag: null, savedAt: null });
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
      const to = signed.isNew ? '/welcome' : safePath(next ?? signed.next);
      await navigate(to, { replace: true });
    },
    [client, navigate],
  );
}
