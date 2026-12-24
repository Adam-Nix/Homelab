import { OfflineError } from '~/api/errors';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import styles from './Home.module.css';
import { messages } from './messages';

const text = messages.failed;

/** One part of the page failed. The rest, and the rack, still work. */
export function Failed({ error, busy, retry }: { error: Error; busy: boolean; retry: () => void }) {
  return (
    <div className={styles.failed}>
      <Hint tone="warning">{error instanceof OfflineError ? text.offline : text.broken}</Hint>
      <Button busy={busy} onClick={retry}>
        {text.retry}
      </Button>
    </div>
  );
}
