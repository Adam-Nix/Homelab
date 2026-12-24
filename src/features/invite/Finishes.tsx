import styles from './invite.module.css';
import { messages } from './messages';

export function Finishes() {
  return (
    <ul role="list" className={styles.finishes} aria-label={messages.finishes}>
      {(['blueprint', 'oxide'] as const).map((finish) => (
        <li key={finish} className={styles.finish} data-finish={finish}>
          {messages[finish]}
        </li>
      ))}
    </ul>
  );
}
