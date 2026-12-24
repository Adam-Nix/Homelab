import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { useSite } from '~/app/site';
import { Icon } from '~/components/Icon';
import { Time } from '~/components/Time';
import styles from './Notices.module.css';
import { messages } from './notice-messages';

function useOnline() {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener('online', notify);
      window.addEventListener('offline', notify);
      return () => {
        window.removeEventListener('online', notify);
        window.removeEventListener('offline', notify);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** True once the person has gone on from the page that was loaded. */
function useMovedOn() {
  const { pathname } = useLocation();
  const [landed] = useState(pathname);
  const [moved, setMoved] = useState(false);
  if (pathname !== landed && !moved) setMoved(true);
  useEffect(() => {
    // Without the mark the notice stays hidden, even if this component starts afresh.
    if (moved) document.querySelector('meta[name="saved-at"]')?.remove();
  }, [moved]);
  return moved;
}

/**
 * Says when the page is a saved copy, or the connection has gone. The first is
 * in every page from the server and hidden by the stylesheet, so it is there as
 * soon as a saved copy is shown: the service worker adds the mark it looks for.
 */
export function SavedPageNotice() {
  const { renderedAt } = useSite();
  const online = useOnline();
  const moved = useMovedOn();
  // The offline page says all this itself.
  const offlinePage = useLocation().pathname === '/offline';

  return (
    <div data-print="hide">
      {renderedAt && !moved && !offlinePage && (
        <div className={styles.savedPage}>
          <Icon name="offline" size="s" />
          <p>
            {messages.saved.page} <Time iso={renderedAt} format="full" />.
          </p>
        </div>
      )}
      <div role="status">
        {!online && !offlinePage && <p className={styles.offline}>{messages.saved.offline}</p>}
      </div>
    </div>
  );
}
