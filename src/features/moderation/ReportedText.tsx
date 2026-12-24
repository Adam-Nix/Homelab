import type { Report } from '~/api/contract/account';
import styles from './ModerationPage.module.css';
import { messages } from './messages';

/** The words the report is about, as `clear-note` would find them. */
export function ReportedText({ report: { appName, text } }: { report: Report }) {
  const instead =
    text === null ? messages.appLeft : appName === null ? messages.noBio : messages.noNote(appName);
  return (
    <figure className={styles.text}>
      <figcaption>{appName === null ? messages.bio : messages.note(appName)}</figcaption>
      {text ? <blockquote>{text}</blockquote> : <p>{instead}</p>}
    </figure>
  );
}
