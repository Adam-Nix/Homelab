import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { lists } from '~/api/queries';
import { useSession } from '~/app/session';
import { Button, ButtonLink } from '~/components/Button';
import { Hint, State } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { Entry } from './Entry';
import styles from './NotificationsPage.module.css';
import { messages } from './messages';
import { useMarkRead } from './use-mark-read';

export function NotificationsPage() {
  const query = useSuspenseInfiniteQuery(lists.notifications(browserApi));
  const items = query.data.pages.flatMap((page) => page.data.items);
  const { unreadNotifications } = useSession();
  useMarkRead(items[0]?.at, unreadNotifications > 0 || items.some((item) => !item.read));

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{messages.title}</h1>
        <p>{messages.intro}</p>
        <p>
          <Link to="/settings#notifications" className={styles.controls}>
            {messages.controls}
          </Link>
        </p>
      </header>
      <SavedCopy savedAt={query.data.pages[0]?.savedAt ?? null} />
      {items.length === 0 ? (
        <State
          icon="bell"
          title={messages.emptyTitle}
          actions={
            <ButtonLink to="/my-homelab" icon="rack">
              {messages.share}
            </ButtonLink>
          }
        >
          <p>{messages.emptyBody}</p>
        </State>
      ) : (
        <ul role="list" className={styles.list} aria-label={messages.listLabel}>
          {items.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
      {query.isFetchNextPageError && <Hint tone="error">{messages.moreFailed}</Hint>}
      {query.hasNextPage && (
        <div>
          <Button busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            {messages.more}
          </Button>
        </div>
      )}
    </div>
  );
}
