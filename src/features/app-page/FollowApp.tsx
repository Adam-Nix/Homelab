import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { keys } from '~/api/queries';
import { signInPath, useSession } from '~/app/session';
import { Button, ButtonLink } from '~/components/Button';
import { useToasts } from '~/components/Toasts';
import { isSignedOut, SignedOutHint, whyNot } from '~/features/auth/SignedOutHint';
import { messages } from './messages';

interface FollowAppProps {
  slug: string;
  name: string;
  following: boolean;
}

export function FollowApp({ slug, name, following }: FollowAppProps) {
  const { person } = useSession();
  const { pathname } = useLocation();
  const client = useQueryClient();
  const { say } = useToasts();

  const change = useMutation({
    mutationFn: async (follow: boolean) => {
      const api = await browserApi();
      const target = { params: { slug } };
      await (follow ? api.followApp(target) : api.unfollowApp(target));
    },
    onSuccess: async (_, follow) => {
      say(follow ? messages.followed(name) : messages.unfollowed(name), {
        undo: () => change.mutate(!follow),
      });
      await Promise.all(
        [keys.app(slug), keys.following, keys.roundup].map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      );
    },
    onError: (error) => {
      if (!isSignedOut(error)) say(whyNot(error, messages.followFailed));
    },
  });

  if (!person) {
    return (
      <ButtonLink to={signInPath(pathname, 'follow')} icon="add">
        {messages.follow}
      </ButtonLink>
    );
  }
  return (
    <>
      <Button
        icon={following ? 'check' : 'add'}
        busy={change.isPending}
        onClick={() => change.mutate(!following)}
      >
        {following ? messages.unfollow : messages.follow}
      </Button>
      <SignedOutHint error={change.error} />
    </>
  );
}
