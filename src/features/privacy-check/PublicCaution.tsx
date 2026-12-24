import { useEffect, useRef, useState } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import type { Visibility } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { messages } from './messages';
import styles from './PublicCaution.module.css';

interface PublicCautionProps {
  apps: Pick<AppRef, 'caution'>[];
  visibility: Visibility;
  onLinkOnly: () => void;
  busy?: boolean;
}

/** A gentle word about listing a password manager or remote access in public. It blocks nothing. */
export function PublicCaution({ apps, visibility, onLinkOnly, busy }: PublicCautionProps) {
  const kinds = [...new Set(apps.flatMap((app) => app.caution ?? []))];
  const shown = visibility === 'public' && kinds.length > 0;
  const [asked, setAsked] = useState(false);
  const done = useRef<HTMLParagraphElement>(null);

  // The button goes once the rack is link-only, so focus moves to what says so.
  useEffect(() => {
    if (asked && !shown) done.current?.focus();
  }, [asked, shown]);

  if (!shown) {
    if (!asked || visibility !== 'link') return null;
    return (
      <p ref={done} tabIndex={-1}>
        {messages.nowLinkOnly}
      </p>
    );
  }
  return (
    <div className={styles.caution}>
      {kinds.map((kind) => (
        <Hint key={kind} tone="warning">
          {messages.caution[kind]}
        </Hint>
      ))}
      <Button
        busy={busy}
        onClick={() => {
          setAsked(true);
          onLinkOnly();
        }}
      >
        {messages.linkOnly}
      </Button>
    </div>
  );
}
