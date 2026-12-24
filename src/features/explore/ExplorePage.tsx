import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { Icon } from '~/components/Icon';
import { categoryNames } from '~/messages/vocabulary';
import { ActiveFilters } from './ActiveFilters';
import { CableTab } from './CableTab';
import styles from './ExplorePage.module.css';
import { FilterForm } from './FilterForm';
import { Results } from './Results';
import { type Filters, activeFilters, explorePath, purposes, readFilters, toSearch } from './filters';
import { messages } from './messages';
import { allApps, matchingApps } from './queries';

/** A chip takes itself away when pressed, so focus moves to the results it changed. */
function useFocusAfterRemoval(search: string) {
  const heading = useRef<HTMLHeadingElement>(null);
  const removing = useRef(false);
  useEffect(() => {
    if (!removing.current) return;
    removing.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [search]);
  return { heading, onRemove: () => (removing.current = true) };
}

export function ExplorePage() {
  const [search] = useSearchParams();
  const filters = readFilters(search);
  const apps = useQuery(allApps(browserApi)).data ?? [];
  const { heading, onRemove } = useFocusAfterRemoval(toSearch(filters));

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
        <ActiveFilters filters={filters} apps={apps} onRemove={onRemove} />
        {activeFilters(filters).length === 0 && <Browse />}
        {filters.q && <Matching filters={filters} />}
        <section className={styles.results} aria-labelledby="results">
          <h2 id="results" ref={heading} tabIndex={-1}>
            {messages.results}
          </h2>
          <Results filters={filters} apps={apps} />
        </section>
      </div>
    </div>
  );
}

function Browse() {
  return (
    <nav className={styles.browse} aria-labelledby="browse">
      <h2 id="browse">{messages.browse}</h2>
      <ul role="list">
        {purposes
          .filter((purpose) => purpose !== 'other')
          .map((purpose) => (
            <li key={purpose}>
              <Link to={explorePath({ purpose })}>
                <Icon name={purpose} />
                <span>{categoryNames[purpose]}</span>
              </Link>
            </li>
          ))}
      </ul>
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
