import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { clearPrivateData } from '~/offline/private-data';
import { useMyRack } from '~/offline/use-my-rack';
import { describeError } from '../auth/describe-error';
import { messages } from './messages';
import { Section } from './Section';
import styles from './settings.module.css';

const text = messages.signOut;

export function SignOutSection() {
  const { waiting } = useMyRack();
  const [warned, setWarned] = useState(false);
  const out = useMutation({
    mutationFn: async () => {
      await (await browserApi()).signOut();
      await clearPrivateData();
    },
    // A fresh page, so that nothing held in memory outlives the session.
    onSuccess: () => window.location.assign('/'),
  });
  const busy = out.isPending || out.isSuccess;

  return (
    <Section id="sign-out" title={text.title}>
      <p>{text.lead}</p>
      {warned && waiting > 0 ? (
        <>
          <div role="alert">
            <Hint tone="warning">{text.waiting(waiting)}</Hint>
          </div>
          <div className={styles.row}>
            <Button look="danger" busy={busy} onClick={() => out.mutate()}>
              {text.anyway}
            </Button>
            <Button onClick={() => setWarned(false)}>{text.stay}</Button>
          </div>
        </>
      ) : (
        <Button busy={busy} onClick={() => (waiting > 0 ? setWarned(true) : out.mutate())}>
          {text.action}
        </Button>
      )}
      {out.error && <Hint tone="error">{describeError(out.error)}</Hint>}
    </Section>
  );
}
