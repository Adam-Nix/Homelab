import { useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import { Button, ButtonLink } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { Hint, State } from '~/components/Notice';
import styles from './auth.module.css';
import { describeError } from './describe-error';
import { messages } from './messages';
import { useEnter } from './session-change';

const text = messages.link;

/**
 * Opening the address does nothing on its own, because mail scanners open every
 * link they see. Only the button uses it up.
 */
export function EmailLinkPage() {
  const [search] = useSearchParams();
  const token = search.get('token');
  const hydrated = useHydrated();
  const enter = useEnter();
  const open = useMutation({
    mutationFn: async (secret: string) => (await browserApi()).openEmailLink({ body: { token: secret } }),
    onSuccess: ({ data }) => enter(data),
  });

  const spent = open.error instanceof ApiError && open.error.status === 422;
  if (!token || spent) {
    return (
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
          <Button
            look="main"
            icon="key"
            busy={open.isPending || open.isSuccess}
            disabled={!hydrated}
            onClick={() => open.mutate(token)}
          >
            {text.finish}
          </Button>
          {open.error && <Hint tone="error">{describeError(open.error)}</Hint>}
          <noscript>
            <p>{messages.needsScript}</p>
          </noscript>
        </div>
      </div>
    </div>
  );
}
