import { ShortcutList } from './ShortcutList';
import { TextPage } from './TextPage';
import styles from './TextPage.module.css';
import { help } from './content';
import { messages } from './messages';

export function HelpPage() {
  return (
    <TextPage page={help}>
      <section id="shortcuts">
        <h2>{messages.help.shortcutsTitle}</h2>
        <div className={styles.body}>
          <ShortcutList />
          <p>{messages.help.shortcutsNote}</p>
        </div>
      </section>
    </TextPage>
  );
}
