import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { AppRef } from '~/api/contract/catalogue';
import type { RackSummary } from '~/api/contract/racks';
import { queries } from '~/api/queries';
import { useLateTitle } from '~/app/late-title';
import { useSession } from '~/app/session';
import { SavedCopy } from '~/components/SavedCopy';
import { CableTab } from '../explore/CableTab';
import { hardwareLine } from '../explore/hardware-line';
import { ChangeSides } from './ChangeSides';
import styles from './ComparePage.module.css';
import { OnlyRack } from './OnlyRack';
import { Suggestions } from './Suggestions';
import { messages } from './messages';

export function ComparePage({ a, b }: { a: string; b: string }) {
  const { data: result } = useSuspenseQuery(queries.compare(browserApi, a, b));
  const comparison = result.data;
  const viewer = useSession().person?.handle;
  const wants = useQuery({ ...queries.wants(browserApi), enabled: viewer !== undefined }).data?.data.items;
  const { shared, onlyA, onlyB, suggestions } = comparison;
  const sides = [comparison.a, comparison.b] as const;
  const [first, second] = sides;
  useLateTitle(messages.metaTitle(first.owner.displayName, second.owner.displayName));

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{messages.title(first.owner.displayName, second.owner.displayName)}</h1>
        <p>{messages.summary(shared.length)}</p>
        <SavedCopy savedAt={result.savedAt} />
      </header>
      <div className={styles.racks}>
        <Plate rack={first} side="a" />
        <Plate rack={second} side="b" />
        <Shared apps={shared} />
        {([0, 1] as const).map((index) => {
          const rack = sides[index];
          const other = sides[index === 0 ? 1 : 0].owner;
          return (
            <OnlyRack
              key={rack.owner.handle}
              side={index === 0 ? 'a' : 'b'}
              rack={rack}
              apps={index === 0 ? onlyA : onlyB}
              isViewer={viewer === rack.owner.handle}
              other={other.displayName}
              otherIsViewer={viewer === other.handle}
            />
          );
        })}
      </div>
      <Suggestions
        sides={sides}
        lists={[suggestions.forA, suggestions.forB]}
        viewer={viewer}
        wanted={new Set(wants?.map((want) => want.app.id))}
      />
      <ChangeSides a={a} b={b} />
    </div>
  );
}

/** The top of each rack: whose it is and what it runs on. */
function Plate({ rack, side }: { rack: RackSummary; side: 'a' | 'b' }) {
  return (
    <div className={styles.plate} data-side={side} data-finish={rack.finish}>
      <p className={styles.owner}>
        <Link to={`/@${rack.owner.handle}`}>{rack.owner.displayName}</Link>
        <span>{messages.appCount(rack.appCount)}</span>
      </p>
      {rack.hardware.map((host) => (
        <p key={host.id} className={styles.host}>
          {hardwareLine(host)}
        </p>
      ))}
    </div>
  );
}

/** Apps both run, each drawn as a cable from one rack to the other. */
function Shared({ apps }: { apps: AppRef[] }) {
  return (
    <section className={styles.shared} aria-labelledby="shared">
      <h2 id="shared">{messages.shared}</h2>
      {apps.length === 0 ? (
        <p>{messages.noShared}</p>
      ) : (
        <ul role="list">
          {apps.map((app) => (
            <li key={app.id}>
              {/* The same app at both ends. Read out once, from the middle. */}
              <span className={styles.end} aria-hidden="true">
                {app.name}
              </span>
              <span className={styles.cable} data-cable={app.cable}>
                <CableTab cable={app.cable} />
                <span className={styles.name}>
                  {app.slug ? <Link to={`/apps/${app.slug}`}>{app.name}</Link> : app.name}
                </span>
                <CableTab cable={app.cable} />
              </span>
              <span className={styles.end} aria-hidden="true">
                {app.name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
