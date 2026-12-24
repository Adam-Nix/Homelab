import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { browserApi } from '~/api/browser-client';
import { messages as appMessages } from '~/app/messages';
import type { CatalogueApp } from '~/api/contract/catalogue';
import { lists } from '~/api/queries';
import { useSession } from '~/app/session';
import { Button, ButtonLink } from '~/components/Button';
import { Hint, State } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { filterLabel } from './ActiveFilters';
import { RowSkeletons } from './ExploreSkeleton';
import { RackRow } from './RackRow';
import styles from './Results.module.css';
import { type Filters, explorePath, loosest, without } from './filters';
import { messages } from './messages';

/** After "Show more", reading carries on at the first rack that is new. */
function useFocusFirstNew(count: number) {
  const list = useRef<HTMLUListElement>(null);
  const from = useRef<number | null>(null);
  useEffect(() => {
    if (from.current === null || count <= from.current) return;
    list.current?.children[from.current]?.querySelector('a')?.focus();
    from.current = null;
  }, [count]);
  return { list, mark: () => (from.current = count) };
}

export function Results({ filters, apps }: { filters: Filters; apps: CatalogueApp[] }) {
  const query = useInfiniteQuery({
    ...lists.explore(browserApi, filters),
    placeholderData: keepPreviousData,
  });
  const viewer = useSession().person?.handle ?? null;
  const racks = query.data?.pages.flatMap((page) => page.data.items) ?? [];
  const { list, mark } = useFocusFirstNew(racks.length);
  const busy = query.isPlaceholderData;

  if (!query.data) {
    if (!query.isError) return <RowSkeletons />;
    return (
      <State
        icon="warning"
        title={messages.failed.title}
        level={3}
        actions={<Button onClick={() => void query.refetch()}>{appMessages.tryAgain}</Button>}
      >
        <p>{messages.failed.body}</p>
      </State>
    );
  }

  const status = busy ? messages.updating : messages.shown(racks.length, query.hasNextPage);
  return (
    <>
      <SavedCopy savedAt={query.data.pages[0]?.savedAt ?? null} />
      <p role="status" className={racks.length === 0 && !busy ? 'visuallyHidden' : styles.count}>
        {status}
      </p>
      {racks.length === 0 && !busy && <Empty filters={filters} apps={apps} />}
      <ul role="list" ref={list} className={styles.rows} aria-busy={busy || undefined}>
        {racks.map((rack) => (
          <RackRow key={rack.owner.handle} rack={rack} viewer={viewer} />
        ))}
      </ul>
      {query.isFetchNextPageError && <Hint tone="error">{messages.moreFailed}</Hint>}
      {query.hasNextPage && (
        <p>
          <Button
            busy={query.isFetchingNextPage}
            data-needs-script
            onClick={() => {
              mark();
              void query.fetchNextPage();
            }}
          >
            {messages.more}
          </Button>
        </p>
      )}
    </>
  );
}

function Empty({ filters, apps }: { filters: Filters; apps: CatalogueApp[] }) {
  const name = loosest(filters);
  const text = messages.empty;
  const label = name ? filterLabel(filters, name, apps) : '';
  return (
    <State
      icon="explore"
      title={text.title}
      level={3}
      actions={
        name && (
          <ButtonLink look="main" to={explorePath(without(filters, name))} preventScrollReset>
            {text.action}
          </ButtonLink>
        )
      }
    >
      <p>{name ? text.loosen(label) : text.nobody}</p>
    </State>
  );
}
