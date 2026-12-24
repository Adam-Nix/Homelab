import { shortcuts } from './shortcuts';
import styles from './TextPage.module.css';

export function ShortcutList() {
  return (
    <dl className={styles.keys}>
      {shortcuts.map(({ key, does }) => (
        <div key={key}>
          <dt>
            <kbd>{key}</kbd>
          </dt>
          <dd>{does}</dd>
        </div>
      ))}
    </dl>
  );
}
