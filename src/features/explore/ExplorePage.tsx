import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { useMediaQuery } from '~/components/hydration';
import { Icon } from '~/components/Icon';
import { categoryNames } from '~/messages/vocabulary';
import { ActiveFilters } from './ActiveFilters';
import { CableTab } from './CableTab';
import styles from './ExplorePage.module.css';
import { FilterForm } from './FilterForm';
import { Results } from './Results';
import { type Filters, activeFilters, explorePath, purposes, readFilters, toSearch } from './filters';
import { messages } from './messages';
import { allApps, matchingApps, readCursor } from './queries';

/**
 * A chip, a purpose or "Remove that filter" takes itself away when pressed, so
 * focus moves to the results it changed.
 */
function useFocusResults(search: string) {
  const heading = useRef<HTMLHeadingElement>(null);
  const leaving = useRef(false);
  useEffect(() => {
    if (!leaving.current) return;
    leaving.current = false;
    // Someone who has gone on to type meanwhile stays where they are.
    if (document.activeElement?.matches('input, select')) return;
    heading.current?.focus({ preventScroll: true });
  }, [search]);
  return { heading, focusResults: () => (leaving.current = true) };
}

export function ExplorePage() {
  const [search] = useSearchParams();
  const filters = readFilters(search);
  const apps = useQuery(allApps(browserApi)).data ?? [];
  const { heading, focusResults } = useFocusResults(toSearch(filters));
  const cursor = readCursor(search);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{messages.title}</h1>
        <p>{messages.intro}</p>
      </header>
      <div className={styles.side}>
        <FilterForm filters={filters} apps={apps} />
      </div>
      <div className={styles.main}>
        <ActiveFilters filters={filters} apps={apps} onRemove={focusResults} />
        {activeFilters(filters).length === 0 && <Browse onChoose={focusResults} />}
        {filters.q && <Matching filters={filters} />}
        <section className={styles.results} aria-labelledby="results">
          <h2 id="results" ref={heading} tabIndex={-1}>
            {messages.results}
          </h2>
          <Results filters={filters} apps={apps} cursor={cursor} onRemove={focusResults} />
        </section>
      </div>
    </div>
  );
}

/** Folded away on a phone, so the racks are not pushed below the first screen. */
function Browse({ onChoose }: { onChoose: () => void }) {
  const wide = useMediaQuery('(width >= 64rem)');
  const [opened, setOpened] = useState(false);
  return (
    <nav className={styles.browse} aria-label={messages.browse}>
      <h2>{messages.browse}</h2>
      <details
        open={wide || opened}
        onToggle={(event) => {
          if (!wide) setOpened(event.currentTarget.open);
        }}
      >
        <summary>{messages.browse}</summary>
        <ul role="list">
          {purposes
            .filter((purpose) => purpose !== 'other')
            .map((purpose) => (
              <li key={purpose}>
                <Link to={explorePath({ purpose })} preventScrollReset onClick={onChoose}>
                  <Icon name={purpose} />
                  <span>{categoryNames[purpose]}</span>
                </Link>
              </li>
            ))}
        </ul>
      </details>
    </nav>
  );
}

/** Apps whose name or summary has the words, above the racks. */
function Matching({ filters }: { filters: Filters }) {
  const found = useQuery(matchingApps(browserApi, filters)).data?.data.items ?? [];
  if (found.length === 0) return null;
  return (
    <section className={styles.apps} aria-labelledby="apps">
      <h2 id="apps">{messages.matchingApps}</h2>
      <ul role="list">
        {found.map((app) => (
          <li key={app.id}>
            <Link to={`/apps/${app.slug}`}>
              <CableTab cable={app.cable} />
              <span>
                <strong>{app.name}</strong>
                <small>{app.summary}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
