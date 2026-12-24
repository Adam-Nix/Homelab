import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import type { ReportInput } from '~/api/contract/account';
import type { PersonRef } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { isSignedOut } from '~/features/auth/SignedOutHint';
import { signInPath, useSession } from '~/app/session';
import { useToasts } from '~/components/Toasts';
import { messages } from './messages';

export type PersonAction = 'follow' | 'unfollow' | 'mute' | 'unmute' | 'block' | 'unblock';

/** Carries the person along, because an undo can be pressed after moving to someone else's rack. */
interface Request {
  action: PersonAction;
  person: PersonRef;
  /** For a block: you followed them. For its undo: follow them again. */
  followed?: boolean;
}

/** Follow, mute and block, each reversible from the message that confirms it. */
export function usePersonActions(owner: PersonRef, following = false) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { person } = useSession();
  const { say } = useToasts();

  const mutation = useMutation({
    mutationFn: async ({ action, person: { handle }, followed }: Request) => {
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
      // Blocking ended your follow, so taking the block back has to restore it.
      if (action === 'unblock' && followed) await api.followPerson(target);
    },
    onSuccess: (_, { action, person: about, followed }) => {
      const name = about.displayName;
      const text = messages.more;
      const undo = (reverse: PersonAction) => ({
        undo: () => mutation.mutate({ action: reverse, person: about, followed }),
      });
      if (action === 'mute') say(text.muteDone(name), undo('unmute'));
      if (action === 'unmute') say(text.unmuteDone(name));
      if (action === 'block') say(text.blockDone(name), undo('unblock'));
      if (action === 'unblock') say(text.unblockDone(name));
    },
    onError: (error) => {
      if (!isSignedOut(error)) say(messages.followFailed);
    },
    // Also after a failure: the first of two steps may have gone through.
    onSettled: async (_data, _error, { person: about }) => {
      await client.invalidateQueries({ queryKey: keys.rack(about.handle) });
      await client.invalidateQueries({
        predicate: ({ queryKey: [kind] }) => kind === 'me' || kind === 'explore',
      });
    },
  });

  return {
    error: mutation.error,
    pending: mutation.isPending ? mutation.variables.action : null,
    run: (action: PersonAction) => {
      if (person) mutation.mutate({ action, person: owner, followed: action === 'block' && following });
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
