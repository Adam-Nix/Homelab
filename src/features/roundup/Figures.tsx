import type { Roundup } from '~/api/contract/account';
import type { AppRef } from '~/api/contract/catalogue';
import { AppName, Panel } from '~/features/rack/RackLists';
import styles from './RoundupPage.module.css';
import { messages } from './messages';

type Counted = Extract<Roundup['added'], { status: 'ok' }>;

interface TrendProps {
  words: typeof messages.added | typeof messages.leaving;
  trend: Counted;
  /** IDs of the apps in your own rack. */
  mine: Set<string>;
}

/** The most common one as a sentence with its basis, then the rest as a short table. */
export function Trend({ words, trend, mine }: TrendProps) {
  const [first, ...rest] = trend.items;
  const yours = (app: AppRef) => mine.has(app.id) && <span className={styles.yours}>{messages.youRun}</span>;
  return (
    <Panel title={words.title}>
      {first ? (
        <p className={styles.lead}>
          {words.lead(first.racks, trend.basis)}
          <AppName app={first.app} />. {yours(first.app)}
        </p>
      ) : (
        <p>{words.none}</p>
      )}
      {rest.length > 0 && (
        <>
          <h3 className={styles.also}>{words.also}</h3>
          <ul role="list" className={styles.tally}>
            {rest.map(({ app, racks }) => (
              <li key={app.id}>
                <span>
                  <AppName app={app} /> {yours(app)}
                </span>
                <span className={styles.count}>{messages.outOf(racks, trend.basis)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

interface FollowedProps {
  apps: Roundup['followedApps'];
  /** IDs of the apps in your own rack. */
  mine: Set<string>;
}

export function FollowedApps({ apps, mine }: FollowedProps) {
  const counted = apps.flatMap(({ app, addedBy }) => (addedBy.status === 'ok' ? [{ app, addedBy }] : []));
  if (counted.length === 0) return null;
  return (
    <Panel title={messages.followed.title}>
      <ul role="list" className={styles.lines}>
        {counted.map(({ app, addedBy }) => (
          <li key={app.id}>
            <strong>
              <AppName app={app} />
            </strong>
            {messages.followed.line(addedBy.value, addedBy.basis, mine.has(app.id))}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
