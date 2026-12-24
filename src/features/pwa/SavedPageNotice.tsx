import { useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { useSite } from '~/app/site';
import { Icon } from '~/components/Icon';
import { Time } from '~/components/Time';
import { useHydrated } from '~/components/hydration';
import styles from './Notices.module.css';
import { messages } from './messages';

/** A page made this long before it opened did not come straight from the server. */
const fresh = 60_000;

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

/** Says when the page is a saved copy, or the connection has gone. */
export function SavedPageNotice() {
  const { renderedAt } = useSite();
  const hydrated = useHydrated();
  const online = useOnline();
  const { pathname } = useLocation();
  const made = Date.parse(renderedAt);
  const saved = hydrated && performance.timeOrigin - made > fresh;
  // The offline page says all this itself.
  if (pathname === '/offline' || (!saved && online)) return null;

  return (
    <div className={styles.saved} role="status" data-print="hide">
      <Icon name="offline" size="s" />
      <div>
        {saved && (
          <p>
            {messages.saved.page} <Time iso={renderedAt} format="full" />.
          </p>
        )}
        {!online && <p>{messages.saved.offline}</p>}
      </div>
    </div>
  );
}
