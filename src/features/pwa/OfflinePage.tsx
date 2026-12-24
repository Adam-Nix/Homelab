import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { keys } from '~/api/queries';
import { useSite } from '~/app/site';
import { ButtonLink } from '~/components/Button';
import { Icon } from '~/components/Icon';
import { Time } from '~/components/Time';
import { apps } from '~/messages/plural';
import { sameOriginPath } from '~/sw/messages';
import styles from './OfflinePage.module.css';
import { messages } from './messages';
import { type Saved, readSaved } from './saved-racks';

const text = messages.offline;

function useSaved() {
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    readSaved().then(setSaved, () => setSaved({ own: null, racks: [] }));
  }, []);
  return saved;
}

function useBackOnline() {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    const back = () => setOnline(true);
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, []);
  return online;
}

/**
 * The page was saved without cookies, so it starts as a visitor's. Asking again
 * lets the saved session answer, and the navigation becomes your own.
 */
function useOwnSession() {
  const client = useQueryClient();
  useEffect(() => {
    void client.refetchQueries({ queryKey: keys.session });
  }, [client]);
}

export function OfflinePage() {
  useOwnSession();
  const saved = useSaved();
  const back = useBackOnline();
  const [search] = useSearchParams();
  const { origin } = useSite();
  const from = sameOriginPath(search.get('from'), origin || 'https://localhost');

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1>{text.title}</h1>
        <p>{text.lead}</p>
        <div role="status">{back && <p>{text.back}</p>}</div>
        {from && (
          <p>
            {/* A full load, so the page comes from the server. */}
            <a href={from}>{text.retry}</a>
          </p>
        )}
        {saved?.own && (
          <ButtonLink look="main" icon="rack" to="/my-rack">
            {text.yours}
          </ButtonLink>
        )}
      </header>
      <section className={styles.panel}>
        <h2>{text.racks}</h2>
        <SavedRacks racks={saved?.racks} />
      </section>
      <section className={styles.works}>
        <h2>{text.works}</h2>
        <ul>
          {text.worksList.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function SavedRacks({ racks }: { racks: Saved['racks'] | undefined }) {
  return (
    <>
      <p role="status" className="visuallyHidden">
        {racks && racks.length > 0 && text.found(racks.length)}
      </p>
      <RackList racks={racks} />
    </>
  );
}

function RackList({ racks }: { racks: Saved['racks'] | undefined }) {
  if (!racks) return <p>{text.looking}</p>;
  if (racks.length === 0) return <p>{text.none}</p>;
  return (
    <ul role="list" className={styles.racks}>
      {racks.map(({ handle, name, apps: count, savedAt }) => (
        <li key={handle}>
          <Link to={`/@${handle}`}>
            <Icon name="rack" />
            <span>{name}</span>
          </Link>
          <p>
            {apps(count)}
            {savedAt && (
              <>
                {' · '}
                {text.savedOn} <Time iso={savedAt} format="full" />
              </>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
