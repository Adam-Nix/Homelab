import { messages } from '~/app/messages';
import { Icon } from './Icon';
import styles from './SavedCopy.module.css';
import { Time } from './Time';

/** Shown when the service worker answered from this device instead of the network. */
export function SavedCopy({ savedAt }: { savedAt: string | null }) {
  if (!savedAt) return null;
  return (
    <p className={styles.saved} role="status" data-saved-copy>
      <Icon name="offline" size="s" />
      <span>
        {messages.savedCopy} <Time iso={savedAt} format="full" />.
      </span>
    </p>
  );
}
