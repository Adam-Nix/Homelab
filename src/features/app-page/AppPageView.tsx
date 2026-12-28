import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { AppPage } from '~/api/contract/catalogue';
import { queries } from '~/api/queries';
import { useLateTitle } from '~/app/late-title';
import { ButtonLink } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Hint } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { categoryNames } from '~/messages/vocabulary';
import { CableTab } from '../explore/CableTab';
import { explorePath } from '../explore/filters';
import { WantButton } from '../wants/WantButton';
import styles from './AppPageView.module.css';
import { Figures } from './Figures';
import { FollowApp } from './FollowApp';
import { Notes } from './Notes';
import { messages } from './messages';

export function AppPageView({ slug }: { slug: string }) {
  const { data: result } = useSuspenseQuery(queries.app(browserApi, slug));
  const page = result.data;
  useLateTitle(page.app.name);
  return (
    <div className={styles.page}>
      <SavedCopy savedAt={result.savedAt} />
      <Intro page={page} />
      <Figures page={page} />
      <Notes keep={page.keepNotes} stop={page.stopNotes} />
      {page.similar.length > 0 && <Similar apps={page.similar} />}
    </div>
  );
}

function Intro({ page: { app, description, officialUrl, viewer } }: { page: AppPage }) {
  return (
    <header className={styles.intro}>
      <p className={styles.category}>
        <Icon name={app.category} />
        <Link to={explorePath({ purpose: app.category })}>{categoryNames[app.category]}</Link>
      </p>
      <h1>
        <CableTab cable={app.cable} />
        <span>{app.name}</span>
      </h1>
      <p className={styles.description}>{description}</p>
      {app.caution && <Hint tone="warning">{messages.caution[app.caution]}</Hint>}
      <div className={styles.actions}>
        {viewer.isInRack ? (
          <ButtonLink to="/my-homelab" icon="check">
            {messages.inRack}
          </ButtonLink>
        ) : (
          <WantButton app={app} wanted={viewer.isWanted} />
        )}
        <FollowApp slug={app.slug} name={app.name} following={viewer.isFollowing} />
      </div>
      <p className={styles.links}>
        {/* The contract only allows https, and this is the last check before it becomes a link. */}
        {officialUrl.startsWith('https://') && (
          <a href={officialUrl} rel="noopener noreferrer nofollow ugc">
            <span>{messages.official}</span>
            <Icon name="external" size="s" />
          </a>
        )}
        <Link to={explorePath({ app: app.slug })}>{messages.findRacks}</Link>
      </p>
    </header>
  );
}

function Similar({ apps }: { apps: AppPage['similar'] }) {
  return (
    <section className={styles.similar} aria-labelledby="similar">
      <h2 id="similar">{messages.similar}</h2>
      <ul role="list">
        {apps.map((app) => (
          <li key={app.id}>
            <CableTab cable={app.cable} />
            <span>
              {app.slug ? <Link to={`/apps/${app.slug}`}>{app.name}</Link> : app.name}
              <small>{app.summary}</small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
