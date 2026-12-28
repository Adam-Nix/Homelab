import { readDraft } from '~/features/draft/draft-rack';
import styles from './auth.module.css';

/** Says that the practice rack is not lost by signing up. Loaded apart, to keep the page small. */
export default function DraftNote() {
  const count = readDraft()?.items.length ?? 0;
  if (count === 0) return null;
  // Its own wording lives here too, so that it arrives only with the line itself.
  return (
    <p className={styles.strong}>
      {count === 1
        ? 'The app in your practice homelab comes with you.'
        : `The ${String(count)} apps in your practice homelab come with you.`}
    </p>
  );
}
