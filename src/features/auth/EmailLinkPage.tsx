import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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

const text = messages.link;

/** How many changes only this device has. Null until it has been counted. */
function useWaiting() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    void import('~/offline/private-data').then(async ({ countWaiting }) => setCount(await countWaiting()));
  }, []);
  return count;
}

/**
 * Opening the address does nothing on its own, because mail scanners open every
 * link they see. Only the button uses it up.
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

  const spent = open.error instanceof ApiError && open.error.status === 422;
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
          {person && <p className={styles.strong}>{text.signedIn(person.displayName)}</p>}
          {Boolean(waiting) && (
            <Hint tone="warning">{person ? text.ownKept : text.waiting(waiting ?? 0)}</Hint>
          )}
          <Button
            look="main"
            icon="key"
            busy={open.isPending || open.isSuccess}
            // Not offered until it is known what pressing it would cost.
            disabled={!hydrated || waiting === null}
            onClick={() => open.mutate(token)}
          >
            {person && waiting ? text.finishAndDelete(waiting) : text.finish}
          </Button>
          {person && !open.isSuccess && (
            <ButtonLink to="/my-rack">{text.stay(person.displayName)}</ButtonLink>
          )}
          {open.error && <Hint tone="error">{describeError(open.error)}</Hint>}
          <noscript>
            <p>{messages.needsScript}</p>
          </noscript>
        </div>
      </div>
    </div>
  );
}
