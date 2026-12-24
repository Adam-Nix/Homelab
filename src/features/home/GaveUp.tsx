import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { AppPage } from '~/api/contract/catalogue';
import { appConfig } from '~/app.config';
import { Bone, Skeleton } from '~/components/Skeleton';
import { reasonNames } from '~/messages/vocabulary';
import { Failed } from './Failed';
import styles from './Home.module.css';
import { messages } from './messages';
import { homeQueries } from './queries';

const text = messages.gaveUp;

function topReason({ stopReasons }: AppPage) {
  if (stopReasons.status !== 'ok') return null;
  const [top] = [...stopReasons.items].sort((a, b) => b.people - a.people);
  return top ? { ...top, basis: stopReasons.basis } : null;
}

/** Says what kind of thing follows: figures, single people, or some of each. */
function introduction(withFigure: number, rows: number) {
  if (withFigure === rows) return text.figures;
  const minimum = appConfig.minimumRacksForFigures;
  return withFigure === 0 ? text.single(minimum) : text.mixed(minimum);
}

/** A trend where enough people back it; otherwise one person, named as one person. */
export function GaveUp() {
  const results = useQueries({ queries: homeQueries.gaveUp(browserApi) });
  const pages = results.flatMap((result) => (result.data ? [result.data.data] : []));
  const rows = pages.flatMap((page) => {
    const reason = topReason(page);
    const note = page.stopNotes[0];
    return reason || note ? [{ app: page.app, reason, note }] : [];
  });
  const failed = results.find((result) => result.error);
  const waiting = results.some((result) => result.isPending);
  if (rows.length === 0 && !failed && !waiting) return null;

  return (
    <section className={styles.gaveUp} aria-labelledby="gave-up-title">
      <h2 id="gave-up-title">{text.title}</h2>
      {rows.length > 0 && <p>{introduction(rows.filter((row) => row.reason).length, rows.length)}</p>}
      {waiting && rows.length === 0 && (
        <Skeleton label={messages.failed.loading}>
          <Bone />
          <Bone />
          <Bone length="half" />
        </Skeleton>
      )}
      <ul role="list" className={styles.stories}>
        {rows.map(({ app, reason, note }) => (
          <li key={app.id}>
            <h3>
              <Link to={`/apps/${app.slug}`}>{app.name}</Link>
            </h3>
            {reason ? (
              <p className={styles.said}>
                {text.figure(reason.people, reason.basis, app.name, reasonNames[reason.reason])}
              </p>
            ) : (
              note && (
                <figure>
                  <blockquote className={styles.said}>{note.note}</blockquote>
                  <figcaption>
                    <Link to={`/@${note.handle}`}>{text.stopped(note.displayName)}</Link>
                    {note.reason && <span>{reasonNames[note.reason]}</span>}
                  </figcaption>
                </figure>
              )
            )}
          </li>
        ))}
      </ul>
      {failed?.error && (
        <Failed
          error={failed.error}
          busy={results.some((result) => result.isFetching)}
          retry={() => results.forEach((result) => result.error && void result.refetch())}
        />
      )}
    </section>
  );
}
