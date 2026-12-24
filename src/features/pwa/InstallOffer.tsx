import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '~/components/Button';
import styles from './InstallOffer.module.css';
import { type Outcome, useInstall } from './install-store';
import { messages } from './messages';

/** For after someone has finished a rack. Shows nothing when there is nothing to offer. */
export function InstallOffer() {
  const { way, install, decline } = useInstall();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const titleId = useId();
  const status = useRef<HTMLParagraphElement>(null);
  const text = messages.install;

  // The pressed button goes with the offer, so focus moves to what happened.
  useEffect(() => {
    if (outcome) status.current?.focus();
  }, [outcome]);

  return (
    <>
      {way && (
        <section className={styles.offer} aria-labelledby={titleId} data-print="hide">
          <h2 id={titleId}>{text.title}</h2>
          <p>{text.why}</p>
          {way === 'ios' && (
            <ol>
              {text.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
          <div className={styles.actions}>
            {way === 'prompt' && (
              <Button look="main" icon="download" onClick={() => void install().then(setOutcome)}>
                {text.add}
              </Button>
            )}
            <Button
              onClick={() => {
                decline();
                setOutcome('later');
              }}
            >
              {text.no}
            </Button>
          </div>
        </section>
      )}
      <p role="status" tabIndex={-1} ref={status} className={styles.status}>
        {outcome && text[outcome]}
      </p>
    </>
  );
}
