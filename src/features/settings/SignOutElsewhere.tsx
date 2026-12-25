import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { keys } from '~/api/queries';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { ProblemHint } from '../auth/ProblemHint';
import { useFocusNext } from '../auth/use-focus-next';
import { messages } from './messages';
import { Status } from './Section';
import styles from './settings.module.css';

const text = messages.elsewhere;

/** Puts anybody else out of the account. Asks first, because it takes passkeys along. */
export function SignOutElsewhere({ hasEmail }: { hasEmail: boolean }) {
  const client = useQueryClient();
  const hydrated = useHydrated();
  const [asking, setAsking] = useState(false);
  const buttons = useRef<HTMLDivElement>(null);
  const focusNext = useFocusNext();
  // Each swap of buttons leaves focus on the one that changes nothing.
  const ask = (next: boolean) => {
    setAsking(next);
    focusNext(() => buttons.current?.querySelector('[data-safe]'));
  };
  const out = useMutation({
    mutationFn: async () => (await browserApi()).signOutElsewhere(),
    onSuccess: (saved) => {
      client.setQueryData(keys.settings, saved);
      ask(false);
    },
  });

  return (
    <>
      <p>{text.lead}</p>
      {asking && (
        <div role="alert">
          <Hint tone="warning">{text.also(hasEmail)}</Hint>
        </div>
      )}
      <div className={styles.row} ref={buttons}>
        <Button
          look={asking ? 'danger' : undefined}
          data-safe={asking ? undefined : ''}
          busy={out.isPending}
          disabled={!hydrated}
          onClick={() => (asking ? out.mutate() : ask(true))}
        >
          {text.action}
        </Button>
        {asking && (
          // Too late once it has been asked for.
          <Button data-safe="" aria-disabled={out.isPending} onClick={() => !out.isPending && ask(false)}>
            {text.stay}
          </Button>
        )}
      </div>
      {out.error && <ProblemHint error={out.error} />}
      <Status>{out.isSuccess && !asking && text.done}</Status>
    </>
  );
}
