import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { Time } from '~/components/Time';
import styles from './auth.module.css';
import { describeError } from './describe-error';
import { messages } from './messages';
import { PracticeMode } from './PracticeMode';
import { signUpPath } from './safe-path';
import { signInMessages } from './sign-in-messages';
import type { useEmailLink } from './use-email-link';

const text = messages.sent;
/** Long enough for the first message to arrive before someone asks for another. */
const resendAfter = 30_000;

interface EmailSentProps {
  send: ReturnType<typeof useEmailLink>;
  sent: NonNullable<ReturnType<typeof useEmailLink>['sent']>;
  onChangeAddress: () => void;
}

/** Load it with `lazy()`: most people who open the form have not sent anything yet. */
export default function EmailSent({ send, sent, onChangeAddress }: EmailSentProps) {
  const [ready, setReady] = useState(false);
  const [resent, setResent] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setReady(true), resendAfter);
    return () => clearTimeout(timer);
  }, [ready]);

  const { title, to, lasts } = sent.mailed ? text : text.notMailed;
  return (
    <>
      <div className={styles.panel}>
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <p>
          {to} <span className={styles.strong}>{sent.input.email}</span>.
        </p>
        <p>
          {lasts} <Time iso={sent.expiresAt} format="time" />.
        </p>
        {/* Said to everyone, so that it gives away nothing about the address. */}
        {!sent.input.signUp && (
          <p>
            {sent.mailed ? signInMessages.onlyKnown : signInMessages.needsAccount} {signInMessages.newHere}{' '}
            <Link to={signUpPath(sent.input.next)}>{signInMessages.create}</Link>
          </p>
        )}
        <div className={styles.row}>
          {sent.mailed && (
            <Button
              busy={send.isPending}
              aria-disabled={!ready || undefined}
              onClick={() => {
                if (!ready) return;
                setResent(false);
                send.mutate(sent.input, {
                  onSuccess: () => {
                    setResent(true);
                    setReady(false);
                  },
                });
              }}
            >
              {text.again}
            </Button>
          )}
          <Button look="plain" onClick={onChangeAddress}>
            {text.change}
          </Button>
        </div>
        {sent.mailed && (
          <p role="status" className={styles.status}>
            {resent ? text.resent : !ready && text.wait}
          </p>
        )}
        {send.error && <Hint tone="error">{describeError(send.error)}</Hint>}
      </div>
      {sent.link !== undefined && <PracticeMode link={sent.link} />}
    </>
  );
}
