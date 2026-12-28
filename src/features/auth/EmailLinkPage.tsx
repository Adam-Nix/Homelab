import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import { useSession } from '~/app/session';
import { Button, ButtonLink } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { Hint, State } from '~/components/Notice';
import styles from './auth.module.css';
import { describeError } from './describe-error';
import { messages } from './messages';
import { useEnter } from './session-change';
import { useWaiting } from './use-waiting';
import { linkMessages } from './link-messages';

const text = linkMessages;

/**
 * Opening the address does nothing on its own, because mail scanners open every
 * link they see. Only the button uses it up. It says whose account this is first, or somebody could
 * send you a link of their own and have you add to their account.
 */
export function EmailLinkPage() {
  const [search] = useSearchParams();
  const token = search.get('token');
  const hydrated = useHydrated();
  const enter = useEnter();
  const { person } = useSession();
  const waiting = useWaiting();
  const open = useMutation({
    mutationFn: async (secret: string) => (await browserApi()).openEmailLink({ body: { token: secret } }),
    onSuccess: ({ data }) => enter(data),
  });

  const look = useQuery({
    queryKey: ['email-link', token],
    queryFn: async ({ signal }) =>
      (await browserApi()).lookAtEmailLink({ body: { token: token ?? '' } }, { signal }),
    enabled: hydrated && token !== null && !open.isPending && !open.isSuccess,
    staleTime: Infinity,
    gcTime: 0,
  });
  const opens = look.data?.data;
  /** The look failed once. Its error goes while it is tried again, and the button must not. */
  const lookedInVain = !opens && look.errorUpdateCount > 0;

  const spent = [open.error, look.error].some((error) => error instanceof ApiError && error.status === 422);
  const gone = useRef<HTMLDivElement>(null);
  // The button that was pressed went with the old screen.
  useEffect(() => {
    if (spent) gone.current?.querySelector('h1')?.focus();
  }, [spent]);
  if (!token || spent) {
    return (
      <div ref={gone}>
        <State
          icon="mail"
          level={1}
          title={token ? text.usedTitle : text.missingTitle}
          actions={
            <ButtonLink look="main" to="/sign-in">
              {text.newLink}
            </ButtonLink>
          }
        >
          {!token && <p>{text.missingText}</p>}
        </State>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{text.title}</h1>
        <p className={styles.lead}>{text.lead}</p>
      </header>
      <div className={styles.column}>
        <div className={styles.panel}>
          {opens && (
            <>
              <p className={styles.strong}>{text.opens(opens.handle, opens.isNew)}</p>
              <p>{text.notYours}</p>
            </>
          )}
          {person && <p className={styles.strong}>{text.signedIn(person.displayName)}</p>}
          {waiting === 'unknown' && <Hint tone="warning">{messages.maybeWaiting}</Hint>}
          {typeof waiting === 'number' && waiting > 0 && <Hint tone="warning">{text.waiting(waiting)}</Hint>}
          <Button
            look="main"
            icon="key"
            busy={open.isPending || open.isSuccess || (lookedInVain && look.isFetching)}
            // Not offered until it is known whose account it is, and what pressing it would cost.
            disabled={!hydrated || waiting === null || (!opens && !lookedInVain)}
            onClick={() => {
              if (opens) open.mutate(token);
              else void look.refetch();
            }}
          >
            {lookedInVain
              ? text.lookAgain
              : typeof waiting === 'number' && waiting > 0
                ? text.finishAndDelete(waiting)
                : text.finish}
          </Button>
          {person && !open.isSuccess && (
            <ButtonLink to="/my-homelab">{text.stay(person.displayName)}</ButtonLink>
          )}
          {(open.error ?? look.error) && <Hint tone="error">{describeError(open.error ?? look.error)}</Hint>}
          <noscript>
            <p>{messages.needsScript}</p>
          </noscript>
        </div>
      </div>
    </div>
  );
}
