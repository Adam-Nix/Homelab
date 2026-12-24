import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import type { ReportInput } from '~/api/contract/account';
import type { PersonRef } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { signInPath, useSession } from '~/app/session';
import { useToasts } from '~/components/Toasts';
import { messages } from './messages';

export type PersonAction = 'follow' | 'unfollow' | 'mute' | 'unmute' | 'block' | 'unblock';

/** Carries the person along, because an undo can be pressed after moving to someone else's rack. */
interface Request {
  action: PersonAction;
  person: PersonRef;
}

/** Follow, mute and block, each reversible from the message that confirms it. */
export function usePersonActions(owner: PersonRef) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { person } = useSession();
  const { say } = useToasts();

  const mutation = useMutation({
    mutationFn: async ({ action, person: { handle } }: Request) => {
      const api = await browserApi();
      const target = { params: { handle } };
      const calls = {
        follow: api.followPerson,
        unfollow: api.unfollowPerson,
        mute: api.mutePerson,
        unmute: api.unmutePerson,
        block: api.blockPerson,
        unblock: api.unblockPerson,
      };
      await calls[action](target);
    },
    onSuccess: async (_, { action, person: about }) => {
      const name = about.displayName;
      const text = messages.more;
      const undo = (reverse: PersonAction) => ({
        undo: () => mutation.mutate({ action: reverse, person: about }),
      });
      if (action === 'mute') say(text.muteDone(name), undo('unmute'));
      if (action === 'unmute') say(text.unmuteDone(name));
      if (action === 'block') say(text.blockDone(name), undo('unblock'));
      if (action === 'unblock') say(text.unblockDone(name));
      await client.invalidateQueries({ queryKey: keys.rack(about.handle) });
      await client.invalidateQueries({
        predicate: ({ queryKey: [kind] }) => kind === 'me' || kind === 'explore',
      });
    },
    onError: () => say(messages.followFailed),
  });

  return {
    pending: mutation.isPending ? mutation.variables.action : null,
    run: (action: PersonAction) => {
      if (person) mutation.mutate({ action, person: owner });
      else void navigate(signInPath(location.pathname));
    },
  };
}

export function useReport(onSent: () => void) {
  return useMutation({
    mutationFn: async (report: ReportInput) => (await browserApi()).createReport({ body: report }),
    onSuccess: onSent,
  });
}

export const isTooMany = (error: unknown) => error instanceof ApiError && error.status === 429;
