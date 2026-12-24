import { useDeferredValue, useEffect, useRef, useState } from 'react';
import type { AppRef } from '~/api/contract/catalogue';
import type { Visibility } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { messages } from './caution-messages';
import styles from './PublicCaution.module.css';
import { SignInToSend } from './SignInToSend';
import { useUnsentVisibility } from './use-unsent-visibility';

interface PublicCautionProps {
  apps: Pick<AppRef, 'name' | 'caution'>[];
  visibility: Visibility;
  onLinkOnly: () => void;
  busy?: boolean;
  /** The screen around this one already says how to sign in again. */
  signInShown?: boolean;
}

/** A gentle word about listing a password manager or remote access in public. It blocks nothing. */
export function PublicCaution({ apps, visibility, onLinkOnly, busy, signInShown }: PublicCautionProps) {
  const unsent = useUnsentVisibility();
  const kinds = [...new Set(apps.flatMap((app) => app.caution ?? []))];
  const shown = visibility === 'public' && kinds.length > 0;
  const [asked, setAsked] = useState(false);
  const done = useRef<HTMLParagraphElement>(null);
  // A screen reader only announces what arrives in a region it already knows about.
  // So the first paint leaves it empty (which also keeps the button out until the script runs).
  const mounted = useDeferredValue(true, false);

  // The button goes once the rack is link-only, so focus moves to what says so.
  useEffect(() => {
    if (asked && !shown) done.current?.focus();
  }, [asked, shown]);

  const named = (kind: string) => [
    ...new Set(apps.filter((app) => app.caution === kind).map((app) => app.name)),
  ];

  return (
    <>
      <div className={styles.caution}>
        <div className={styles.words} aria-live="polite">
          {mounted &&
            shown &&
            kinds.map((kind) => (
              <Hint key={kind} tone="warning">
                <span>
                  <strong>{messages.named(named(kind))}</strong> {messages.caution[kind]}
                </span>
              </Hint>
            ))}
        </div>
        {mounted && shown && (
          <Button
            busy={busy}
            onClick={() => {
              setAsked(true);
              onLinkOnly();
            }}
          >
            {messages.makeRack} <span className={styles.whole}>{messages.linkOnly}</span>
          </Button>
        )}
      </div>
      {!shown && asked && visibility === 'link' && (
        // One element throughout, so that focus stays and the news is heard when it is sent.
        <p ref={done} tabIndex={-1} aria-live="polite">
          {!unsent && messages.nowLinkOnly}
          {unsent?.told && (unsent.was === 'public' ? messages.stillPublic : messages.notSent)}
          {unsent?.told && !unsent.kept && ` ${messages.keepOpen}`}
          {unsent?.signInNeeded && !signInShown && (
            <>
              {' '}
              <SignInToSend kept={unsent.kept} />
            </>
          )}
        </p>
      )}
    </>
  );
}
