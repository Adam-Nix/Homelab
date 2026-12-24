import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { AppRef } from '~/api/contract/catalogue';
import type { Change, StoppedItem } from '~/api/contract/racks';
import { Time } from '~/components/Time';
import { reasonNames } from '~/messages/vocabulary';
import styles from './RackLists.module.css';
import { messages } from './messages';

/** A link to an app's page, or just its name when somebody typed it in. */
export function AppName({ app }: { app: AppRef }) {
  return app.slug ? <Link to={`/apps/${app.slug}`}>{app.name}</Link> : <span>{app.name}</span>;
}

interface PanelProps {
  /** For links within the page. */
  id?: string;
  title: string;
  children: ReactNode;
}

export function Panel({ id, title, children }: PanelProps) {
  return (
    <section id={id} className={styles.panel}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function ChangeList({ changes }: { changes: Change[] }) {
  const text = messages.changes;
  if (changes.length === 0) return <p>{text.none}</p>;
  return (
    <ul role="list" className={styles.list}>
      {changes.map((change) => (
        <li key={change.id} className={styles.change}>
          <span>
            {text[change.kind]} {change.app && <AppName app={change.app} />}
          </span>
          <span className={styles.when}>
            <Time iso={change.at} format="short" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function StoppedList({ stopped, name }: { stopped: StoppedItem[]; name: string }) {
  const text = messages.stopped;
  if (stopped.length === 0) return <p>{text.none(name)}</p>;
  return (
    <ul role="list" className={styles.list}>
      {stopped.map((item) => (
        <li key={item.id} className={styles.stopped}>
          <p className={styles.change}>
            <strong>
              <AppName app={item.app} />
            </strong>
            <span className={styles.when}>
              <Time iso={item.stoppedAt} format="month" />
            </span>
          </p>
          {item.reason && <p>{reasonNames[item.reason]}</p>}
          {item.note && <blockquote>{item.note}</blockquote>}
          {item.movedTo && (
            <p>
              {text.movedTo} <AppName app={item.movedTo} />
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
