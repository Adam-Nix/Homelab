import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Navigate } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { messages as appMessages } from '~/app/messages';
import type { CatalogueApp } from '~/api/contract/catalogue';
import { ApiError } from '~/api/errors';
import { useSession } from '~/app/session';
import { Button, ButtonLink } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { Hint, State } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { filterLabel } from './ActiveFilters';
import { RowSkeletons } from './ExploreSkeleton';
import { RackRow } from './RackRow';
import styles from './Results.module.css';
import { type Filters, explorePath, loosest, pagePath, without } from './filters';
import { messages } from './messages';
import { exploreList } from './queries';

/** After "Show more", reading carries on at the first rack that is new. */
function useFocusFirstNew(count: number) {
  const list = useRef<HTMLUListElement>(null);
  const from = useRef<number | null>(null);
  useEffect(() => {
    if (from.current === null || count <= from.current) return;
    list.current?.children[from.current]?.querySelector('a')?.focus();
    from.current = null;
  }, [count]);
  return {
    list,
    mark: () => (from.current = count),
    /** Nothing new came, so a later change of list must not move focus. */
    forget: () => (from.current = null),
  };
}

interface ResultsProps {
  filters: Filters;
  apps: CatalogueApp[];
  /** The page the address starts at, when it is not the first. */
  cursor: string | undefined;
  /** Called when the empty state's button is about to take itself away. */
  onRemove: () => void;
}

export function Results({ filters, apps, cursor, onRemove }: ResultsProps) {
  const query = useInfiniteQuery({
    ...exploreList(browserApi, filters, cursor),
    placeholderData: keepPreviousData,
  });
  const viewer = useSession().person?.handle ?? null;
  const hydrated = useHydrated();
  const racks = query.data?.pages.flatMap((page) => page.data.items) ?? [];
  const { list, mark, forget } = useFocusFirstNew(racks.length);
  const busy = query.isPlaceholderData;
  const next = query.data?.pages.at(-1)?.data.nextCursor;

  const showMore = async () => {
    mark();
    if ((await query.fetchNextPage()).isError) forget();
  };

  if (!query.data) {
    if (!query.isError) return <RowSkeletons />;
    // Moving within the app meets the same stale cursor without the server's redirect.
    if (cursor && query.error instanceof ApiError && query.error.status === 400) {
      return <Navigate to={explorePath(filters)} replace />;
    }
    return <Failed error={query.error} onRetry={() => void query.refetch()} />;
  }

  const status = busy ? messages.updating : messages.shown(racks.length, query.hasNextPage);
  return (
    <>
      <SavedCopy savedAt={query.data.pages[0]?.savedAt ?? null} />
      <p role="status" className={racks.length === 0 && !busy ? 'visuallyHidden' : styles.count}>
        {status}
      </p>
      {cursor && (
        <p>
          <ButtonLink to={explorePath(filters)}>{messages.firstPage}</ButtonLink>
        </p>
      )}
      {racks.length === 0 && !busy && <Empty filters={filters} apps={apps} onRemove={onRemove} />}
      <ul role="list" ref={list} className={styles.rows} aria-busy={busy || undefined}>
        {racks.map((rack) => (
          <RackRow key={rack.owner.handle} rack={rack} viewer={viewer} />
        ))}
      </ul>
      {query.isFetchNextPageError && <Hint tone="error">{messages.moreFailed}</Hint>}
      {next && (
        <p>
          {hydrated ? (
            <Button busy={query.isFetchingNextPage} onClick={() => void showMore()}>
              {messages.more}
            </Button>
          ) : (
            // Without script the next racks are a page of their own.
            <ButtonLink to={pagePath(filters, next)}>{messages.nextPage}</ButtonLink>
          )}
        </p>
      )}
    </>
  );
}

/** The list alone failed, so the form and what was typed in it stay. */
function Failed({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const tooMany = error instanceof ApiError && error.status === 429;
  const text = tooMany ? appMessages.errors.tooMany : messages.failed;
  return (
    <div role="status">
      <State
        icon={tooMany ? 'wait' : 'warning'}
        title={text.title}
        level={3}
        actions={<Button onClick={onRetry}>{appMessages.tryAgain}</Button>}
      >
        <p>{text.body}</p>
      </State>
    </div>
  );
}

function Empty({ filters, apps, onRemove }: Omit<ResultsProps, 'cursor'>) {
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
          <ButtonLink
            look="main"
            to={explorePath(without(filters, name))}
            preventScrollReset
            onClick={onRemove}
          >
            {text.action}
          </ButtonLink>
        )
      }
    >
      <p>{name ? text.loosen(label) : text.nobody}</p>
    </State>
  );
}
