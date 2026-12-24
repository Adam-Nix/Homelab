import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { browserApi } from '~/api/browser-client';
import { lists } from '~/api/queries';
import { Button } from '~/components/Button';
import { Hint, State } from '~/components/Notice';
import styles from './ModerationPage.module.css';
import { ReportCard } from './ReportCard';
import { messages } from './messages';
import { useDecide } from './use-decide';

export function ModerationPage() {
  const query = useSuspenseInfiniteQuery(lists.reports(browserApi));
  const all = query.data.pages.flatMap((page) => page.data.items);
  const open = all.filter((report) => report.status === 'open');
  // Open reports come first, so a decided one means there are no more open ones further on.
  const more = query.hasNextPage && all.every((report) => report.status === 'open');
  const list = useRef<HTMLUListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const gone = useRef<{ id: string; index: number } | null>(null);

  const { pending, decide } = useDecide((report) => {
    gone.current = { id: report.id, index: open.findIndex((one) => one.id === report.id) };
  });

  // The card that had focus has gone, so move to the one that took its place.
  useEffect(() => {
    const left = gone.current;
    if (!left || open.some((report) => report.id === left.id)) return;
    gone.current = null;
    const headings = list.current?.querySelectorAll<HTMLElement>('h2');
    const next = headings?.[Math.min(left.index, headings.length - 1)] ?? heading.current;
    next?.focus();
  });

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 ref={heading} tabIndex={-1}>
          {messages.title}
        </h1>
        {open.length > 0 && <p>{more ? messages.waitingMore(open.length) : messages.waiting(open.length)}</p>}
      </header>
      {open.length === 0 && !more ? (
        <State icon="flag" title={messages.emptyTitle}>
          <p>{messages.emptyBody}</p>
        </State>
      ) : (
        <ul role="list" className={styles.list} ref={list}>
          {open.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              pending={pending?.report.id === report.id ? pending.action : null}
              onDecide={(action) => decide(report, action)}
            />
          ))}
        </ul>
      )}
      {query.isFetchNextPageError && <Hint tone="error">{messages.moreFailed}</Hint>}
      {more && (
        <div>
          <Button busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            {messages.more}
          </Button>
        </div>
      )}
    </div>
  );
}
