import { useSuspenseQuery } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import { queries } from '~/api/queries';
import { AppearanceSection } from './AppearanceSection';
import { DataSection } from './DataSection';
import { DeleteSection } from './DeleteSection';
import { HiddenSection } from './HiddenSection';
import type { Why } from './Leaving';
import { messages } from './messages';
import { NotificationsSection } from './NotificationsSection';
import { ProfileSection } from './ProfileSection';
import styles from './settings.module.css';
import { SignInSection } from './SignInSection';
import { SignOutSection } from './SignOutSection';
import { VisibilitySection } from './VisibilitySection';

const contents = [
  ['profile', messages.profile.title],
  ['visibility', messages.visibility.title],
  ['appearance', messages.appearance.title],
  ['notifications', messages.notifications.title],
  ['hidden', messages.hidden.title],
  ['sign-in', messages.signIn.title],
  ['data', messages.data.title],
  ['sign-out', messages.signOut.title],
  ['delete', messages.remove.title],
] as const;

export function SettingsPage({ onLeave }: { onLeave: (why: Why) => void }) {
  const { data } = useSuspenseQuery(queries.settings(browserApi));
  const settings = data.data;
  return (
    <div className={styles.page}>
      <h1>{messages.title}</h1>
      <noscript>
        <p className={styles.wide}>{messages.needsScript}</p>
      </noscript>
      <nav className={styles.nav} aria-label={messages.nav}>
        <ul role="list">
          {contents.map(([id, title]) => (
            <li key={id}>
              <a href={`#${id}`}>{title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.sections}>
        <ProfileSection settings={settings} />
        <VisibilitySection />
        <AppearanceSection />
        <NotificationsSection settings={settings} />
        <HiddenSection />
        <SignInSection settings={settings} />
        <DataSection />
        <SignOutSection onSignedOut={() => onLeave('signed-out')} />
        <DeleteSection handle={settings.handle} onDeleted={() => onLeave('deleted')} />
      </div>
    </div>
  );
}
