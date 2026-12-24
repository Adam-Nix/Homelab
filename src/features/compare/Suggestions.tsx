import { Link } from 'react-router';
import type { AppRef } from '~/api/contract/catalogue';
import type { RackSummary } from '~/api/contract/racks';
import { CableTab } from '../explore/CableTab';
import { WantButton } from '../wants/WantButton';
import styles from './Suggestions.module.css';
import { messages } from './messages';

interface SuggestionsProps {
  sides: readonly [RackSummary, RackSummary];
  /** What the first might try, then what the second might. */
  lists: [AppRef[], AppRef[]];
  viewer: string | undefined;
  wanted: Set<string>;
}

export function Suggestions({ sides, lists, viewer, wanted }: SuggestionsProps) {
  return (
    <section className={styles.suggestions} aria-labelledby="suggestions">
      <h2 id="suggestions">{messages.suggestions}</h2>
      <div className={styles.columns}>
        {lists.map((apps, index) => {
          const to = sides[index === 0 ? 0 : 1].owner;
          const from = sides[index === 0 ? 1 : 0].owner;
          const you = viewer === to.handle;
          return (
            <div key={to.handle} className={styles.list}>
              <h3>
                {you ? messages.forYou(from.displayName) : messages.forName(to.displayName, from.displayName)}
              </h3>
              {apps.length === 0 ? (
                <p>{messages.noSuggestions}</p>
              ) : (
                <ul role="list">
                  {apps.map((app) => (
                    <li key={app.id}>
                      <CableTab cable={app.cable} />
                      <span className={styles.app}>
                        {app.slug ? <Link to={`/apps/${app.slug}`}>{app.name}</Link> : app.name}
                        <small>{app.summary}</small>
                      </span>
                      {/* Typed-in apps have no page and can't be saved. */}
                      {you && app.slug && (
                        <WantButton app={app} wanted={wanted.has(app.id)} from={from.handle} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
