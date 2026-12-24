import { appConfig } from '~/app.config';
import styles from './Brand.module.css';

/** The name on an equipment label: a small faceplate held by two screws. */
export function Brand() {
  return (
    <span className={styles.brand}>
      <span className={styles.tabs} aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {appConfig.name}
    </span>
  );
}
