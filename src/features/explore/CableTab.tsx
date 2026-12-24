import type { Cable } from '~/api/contract/catalogue';
import styles from './CableTab.module.css';

/** The coloured end of an app's patch cable. Decoration: the name is always beside it. */
export function CableTab({ cable }: { cable: Cable }) {
  return <span className={styles.tab} data-cable={cable} aria-hidden="true" />;
}
