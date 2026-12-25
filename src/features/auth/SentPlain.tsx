import { useEffect, useRef } from 'react';
import { Button } from '~/components/Button';
import styles from './auth.module.css';
import { messages } from './messages';
import type { useEmailLink } from './use-email-link';

const text = messages.sent;

interface SentPlainProps {
  sent: NonNullable<ReturnType<typeof useEmailLink>['sent']>;
  onChangeAddress: () => void;
}

/** Stands in if the code for `EmailSent` is lost: the link has gone all the same. */
export function SentPlain({ sent, onChangeAddress }: SentPlainProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const { title, to } = sent.mailed ? text : text.notMailed;
  return (
    <div className={styles.panel}>
      <h2 ref={heading} tabIndex={-1}>
        {title}
      </h2>
      <p>
        {to} <span className={styles.strong}>{sent.input.email}</span>.
      </p>
      <Button look="plain" onClick={onChangeAddress}>
        {text.change}
      </Button>
    </div>
  );
}
