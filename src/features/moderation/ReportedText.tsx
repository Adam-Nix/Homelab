import { useQuery } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { Report } from '~/api/contract/account';
import { queries } from '~/api/queries';
import styles from './ModerationPage.module.css';
import { messages } from './messages';

/**
 * The words the report is about. A report on a whole rack carries none, so the
 * profile text is read from the rack. `clearable` is false when there is nothing to clear.
 */
export function useReportedText({ about, item }: Report) {
  const rack = useQuery({ ...queries.rack(browserApi, about.handle), enabled: !item });
  if (item) {
    return {
      label: messages.note(item.appName),
      body: item.note || messages.noNote(item.appName),
      quoted: item.note !== '',
      clearable: item.note !== '',
      isBio: false,
    };
  }
  const bio = rack.data?.data.owner.bio;
  const missing = rack.isError ? messages.bioFailed : messages.bioLoading;
  return {
    label: messages.bio,
    body: bio === undefined ? missing : bio || messages.noBio,
    quoted: Boolean(bio),
    clearable: Boolean(bio),
    isBio: true,
  };
}

export function ReportedText({ text }: { text: ReturnType<typeof useReportedText> }) {
  return (
    <figure className={styles.text}>
      <figcaption>{text.label}</figcaption>
      {text.quoted ? <blockquote>{text.body}</blockquote> : <p>{text.body}</p>}
    </figure>
  );
}
