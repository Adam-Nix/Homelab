import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { messages as appMessages } from '~/app/messages';
import { Button, ButtonLink } from '~/components/Button';
import { State } from '~/components/Notice';
import { clearAndLeave } from '../auth/session-change';
import { clearDraft } from '../draft/draft-rack';
import { messages } from './messages';

const text = messages.gone;
export type Why = 'signed-out' | 'deleted';

/** Takes the place of Settings once the session has ended, and empties this device. */
export function Leaving({ why }: { why: Why }) {
  const client = useQueryClient();
  const page = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [state, setState] = useState<'clearing' | 'done' | 'failed'>('clearing');

  const clear = useCallback(async () => {
    setState('clearing');
    // Whoever uses this browser next is not to be offered what was picked here.
    clearDraft();
    if (!(await clearAndLeave(client))) setState('failed');
    // A fresh page, so that nothing held in memory outlives the session.
    else if (why === 'signed-out') window.location.assign('/');
    else setState('done');
  }, [client, why]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void clear();
  }, [clear]);

  useEffect(() => page.current?.querySelector('h1')?.focus(), [state]);

  useEffect(() => {
    if (why === 'deleted' && state === 'done') document.title = appMessages.pageTitle(text.title);
  }, [why, state]);

  const done = why === 'deleted' ? text.deleted : text.signedOut;
  return (
    <div ref={page}>
      {state === 'clearing' && <State icon="wait" level={1} title={text.clearing} />}
      {state === 'failed' && (
        <State
          icon="warning"
          level={1}
          title={text.failedTitle}
          actions={
            <Button look="main" onClick={() => void clear()}>
              {appMessages.tryAgain}
            </Button>
          }
        >
          <p>
            {done} {text.failed}
          </p>
        </State>
      )}
      {state === 'done' && (
        <State
          icon="check"
          level={1}
          title={text.title}
          actions={<ButtonLink to="/">{appMessages.goHome}</ButtonLink>}
        >
          <p>{text.text}</p>
        </State>
      )}
    </div>
  );
}
