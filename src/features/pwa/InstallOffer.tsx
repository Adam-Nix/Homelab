import { useId } from 'react';
import { Button } from '~/components/Button';
import styles from './InstallOffer.module.css';
import { useInstall } from './install-store';
import { messages } from './messages';

/** For after someone has finished a rack. Shows nothing when there is nothing to offer. */
export function InstallOffer() {
  const { way, install, decline } = useInstall();
  const titleId = useId();
  if (!way) return null;
  const text = messages.install;

  return (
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
          <Button look="main" icon="download" onClick={() => void install()}>
            {text.add}
          </Button>
        )}
        <Button
          onClick={() => {
            decline();
            document.querySelector('main')?.focus({ preventScroll: true });
          }}
        >
          {text.no}
        </Button>
      </div>
    </section>
  );
}
