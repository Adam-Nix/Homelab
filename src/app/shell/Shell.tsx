import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigation } from 'react-router';
import { appConfig } from '~/app.config';
import type { Session } from '~/api/contract/account';
import { Icon, type IconName } from '~/components/Icon';
import { messages } from '../messages';
import { useSession } from '../session';
import { useSite } from '../site';
import { Brand } from './Brand';
import styles from './Shell.module.css';

interface Destination {
  to: string;
  icon: IconName;
  label: string;
  /** Wording for the bottom bar, where there is less room. */
  short?: string;
  /** Has a place in the bottom bar on phones. The rest are in the header there. */
  bar?: true;
  badge?: number;
}

function destinations({ role, unreadNotifications }: Session): Destination[] {
  const { nav, footer } = messages;
  if (role === 'visitor') {
    return [
      { to: '/', icon: 'rack', label: nav.home, bar: true },
      { to: '/explore', icon: 'explore', label: nav.explore, bar: true },
      { to: '/help', icon: 'documents', label: footer.help, bar: true },
      { to: '/sign-in', icon: 'key', label: nav.signIn, bar: true },
    ];
  }
  return [
    { to: '/my-rack', icon: 'rack', label: nav.myRack, bar: true },
    { to: '/explore', icon: 'explore', label: nav.explore, bar: true },
    { to: '/want-to-try', icon: 'bookmark', label: nav.wants, bar: true },
    { to: '/roundup', icon: 'roundup', label: nav.roundup, short: nav.roundupShort, bar: true },
    { to: '/notifications', icon: 'bell', label: nav.notifications, badge: unreadNotifications },
    { to: '/invite', icon: 'mail', label: nav.invite },
    { to: '/settings', icon: 'settings', label: nav.settings },
    ...(role === 'moderator' ? [{ to: '/moderation', icon: 'flag', label: nav.moderation } as const] : []),
  ];
}

function Badge({ count }: { count: number | undefined }) {
  if (!count) return null;
  return (
    <span className={styles.badge}>
      <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
      <span className="visuallyHidden">, {messages.nav.unread(count)}</span>
    </span>
  );
}

function Destinations({ items }: { items: Destination[] }) {
  return (
    <nav className={styles.nav} aria-label={messages.nav.label} data-print="hide">
      <ul role="list">
        {items.map(({ to, icon, label, short, bar, badge }) => (
          <li key={to} data-bar={bar}>
            <NavLink to={to} end={to === '/'}>
              <Icon name={icon} />
              <span className={styles.navLabel} data-has-short={short ? true : undefined}>
                {label}
              </span>
              {short && (
                <span className={styles.navShort} aria-hidden="true">
                  {short}
                </span>
              )}
              <Badge count={badge} />
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Appears only when a page takes long enough for someone to wonder. */
function LoadingBar() {
  const loading = useNavigation().state === 'loading';
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), 300);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [loading]);
  return (
    <div role="status" className={styles.loading} data-showing={slow || undefined}>
      {slow && <span className="visuallyHidden">{messages.loading}</span>}
    </div>
  );
}

/** After a page change, reading starts at the new page's heading, which announces it too. */
function useFocusOnNavigate() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const heading = document.querySelector<HTMLElement>('main h1');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, [pathname]);
}

/**
 * Firefox takes what lies under the bottom bar to be in view, and does not
 * scroll to it when someone tabs there. Other browsers have already done so.
 */
function useTabbedToInView() {
  useEffect(() => {
    const show = ({ key }: KeyboardEvent) => {
      const focused = document.activeElement;
      if (key !== 'Tab' || !focused?.matches('main *, footer *') || focused.closest('dialog')) return;
      if ('scrollIntoView' in focused) focused.scrollIntoView({ block: 'nearest' });
    };
    document.addEventListener('keyup', show);
    return () => document.removeEventListener('keyup', show);
  }, []);
}

export function Shell({ children }: { children: ReactNode }) {
  const session = useSession();
  const site = useSite();
  const signedIn = session.role !== 'visitor';
  useFocusOnNavigate();
  useTabbedToInView();

  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#main">
        {messages.skip}
      </a>
      <LoadingBar />
      <header className={styles.header} data-print="hide">
        <Link to={signedIn ? '/my-rack' : '/'} className={styles.brand}>
          <Brand />
        </Link>
        {signedIn && (
          <ul role="list" className={styles.account}>
            <li>
              <NavLink to="/notifications">
                <Icon name="bell" />
                <span className="visuallyHidden">{messages.nav.notifications}</span>
                <Badge count={session.unreadNotifications} />
              </NavLink>
            </li>
            <li>
              <NavLink to="/settings">
                <Icon name="settings" />
                <span className="visuallyHidden">{messages.nav.settings}</span>
              </NavLink>
            </li>
          </ul>
        )}
      </header>
      <Destinations items={destinations(session)} />
      {/* Safari only moves focus to a skip target that can take it. */}
      <main id="main" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      <footer className={styles.footer} data-print="hide">
        {site.mock && <p className={styles.sample}>{messages.sampleData}</p>}
        <nav aria-label={messages.footer.label}>
          <ul role="list">
            {(['help', 'about', 'privacy', 'terms', 'accessibility', 'changelog'] as const).map((page) => (
              <li key={page}>
                <Link to={`/${page}`}>{messages.footer[page]}</Link>
              </li>
            ))}
            <li>
              <a href={appConfig.sourceUrl} rel="noopener noreferrer">
                {messages.footer.source}
              </a>
            </li>
          </ul>
        </nav>
      </footer>
    </div>
  );
}
