import { Link } from 'react-router';
import type { AppRef } from '~/api/contract/catalogue';
import type { RackSummary } from '~/api/contract/racks';
import { CableTab } from '../explore/CableTab';
import styles from './ComparePage.module.css';
import { messages } from './messages';

interface OnlyRackProps {
  side: 'a' | 'b';
  rack: RackSummary;
  apps: AppRef[];
  isViewer: boolean;
  other: string;
  otherIsViewer: boolean;
}

export function OnlyRack({ side, rack, apps, isViewer, other, otherIsViewer }: OnlyRackProps) {
  const name = rack.owner.displayName;
  const nothing = isViewer
    ? messages.noneOnlyYou(other)
    : otherIsViewer
      ? messages.noneOnlyThanYou(name)
      : messages.noneOnly(name, other);
  const id = `only-${side}`;
  return (
    <section className={styles.only} data-side={side} data-finish={rack.finish} aria-labelledby={id}>
      <h2 id={id}>{isViewer ? messages.onlyYou : messages.only(name)}</h2>
      {apps.length === 0 ? (
        <p>{nothing}</p>
      ) : (
        <ul role="list">
          {apps.map((app) => (
            <li key={app.id}>
              <CableTab cable={app.cable} />
              {app.slug ? <Link to={`/apps/${app.slug}`}>{app.name}</Link> : <span>{app.name}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
