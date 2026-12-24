import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { ProblemHint } from '../auth/ProblemHint';
import { useFocusNext } from '../auth/use-focus-next';
import { messages } from './messages';
import { Section } from './Section';
import styles from './settings.module.css';

const text = messages.signOut;

export function SignOutSection({ onSignedOut }: { onSignedOut: () => void }) {
  const [waiting, setWaiting] = useState(0);
  const hydrated = useHydrated();
  // The service first: if it cannot be reached, nothing on this device is touched.
  const out = useMutation({
    mutationFn: async () => (await browserApi()).signOut(),
    onSuccess: onSignedOut,
  });
  const busy = out.isPending || out.isSuccess;

  const buttons = useRef<HTMLDivElement>(null);
  const focusNext = useFocusNext();
  // Each swap of buttons leaves focus on the one that changes nothing.
  const focusSafe = () => focusNext(() => buttons.current?.querySelector('[data-safe]'));

  async function ask() {
    const { countWaiting } = await import('~/offline/private-data');
    const count = await countWaiting();
    if (count === 0) out.mutate();
    else {
      setWaiting(count);
      focusSafe();
    }
  }

  return (
    <Section id="sign-out" title={text.title}>
      <p>{text.lead}</p>
      {waiting > 0 ? (
        <>
          <div role="alert">
            <Hint tone="warning">{text.waiting(waiting)}</Hint>
          </div>
          <div className={styles.row} ref={buttons}>
            <Button look="danger" busy={busy} onClick={() => out.mutate()}>
              {text.anyway}
            </Button>
            <Button
              data-safe
              onClick={() => {
                setWaiting(0);
                focusSafe();
              }}
            >
              {text.stay}
            </Button>
          </div>
        </>
      ) : (
        <div ref={buttons}>
          <Button data-safe busy={busy} disabled={!hydrated} onClick={() => void ask()}>
            {text.action}
          </Button>
        </div>
      )}
      {out.error && <ProblemHint error={out.error} />}
    </Section>
  );
}
