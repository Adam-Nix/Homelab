import { Link } from 'react-router';
import type { AppPage } from '~/api/contract/catalogue';
import { reasonNames } from '~/messages/vocabulary';
import styles from './Notes.module.css';
import { messages } from './messages';

const text = messages.notes;

interface Entry {
  handle: string;
  displayName: string;
  note: string;
  reason?: string | null;
}

function NoteList({ title, notes, none }: { title: string; notes: Entry[]; none: string }) {
  return (
    <div className={styles.group}>
      <h3>{title}</h3>
      {notes.length === 0 ? (
        <p>{none}</p>
      ) : (
        <ul role="list">
          {notes.map((entry) => (
            <li key={`${entry.handle} ${entry.note}`}>
              <blockquote>{entry.note}</blockquote>
              <p>
                <Link to={`/@${entry.handle}`}>{entry.displayName}</Link>
                {entry.reason && <span>{entry.reason}</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Single voices, kept visibly apart from the figures. */
export function Notes({ keep, stop }: { keep: AppPage['keepNotes']; stop: AppPage['stopNotes'] }) {
  return (
    <section className={styles.notes} aria-labelledby="notes">
      <h2 id="notes">{text.title}</h2>
      <p>{keep.length + stop.length === 0 ? text.none : text.one}</p>
      {/* With voices from one side only, the other says so: silence would read as an answer. */}
      {keep.length + stop.length > 0 && (
        <div className={styles.columns}>
          <NoteList title={text.keep} notes={keep} none={text.nobodyKeeps} />
          <NoteList
            title={text.stop}
            notes={stop.map((one) => ({ ...one, reason: one.reason && reasonNames[one.reason] }))}
            none={text.nobodyStopped}
          />
        </div>
      )}
    </section>
  );
}
