import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import { Icon } from '~/components/Icon';
import { Bone, Skeleton } from '~/components/Skeleton';
import { Failed } from './Failed';
import styles from './ExampleRack.module.css';
import { messages } from './messages';
import { homeQueries } from './queries';

const text = messages.example;
/** One row of a patch panel. */
const ports = 8;

/** A real rack to look at, laid out as a patch panel with a labelled port for each app. */
export function ExampleRack() {
  const { data, error, isFetching, refetch } = useQuery(homeQueries.example(browserApi));
  // No such rack on this service, so there is no example to offer.
  if (error instanceof ApiError && error.status === 404) return null;
  const rack = data?.data;
  const name = rack?.owner.displayName;

  return (
    <section className={styles.example} aria-labelledby="example-title">
      <h2 id="example-title">{text.title(name ?? 'Ada')}</h2>
      {!rack && error && <Failed error={error} busy={isFetching} retry={() => void refetch()} />}
      {!rack && !error && (
        <Skeleton label={messages.failed.loading}>
          <Bone size="unit" />
        </Skeleton>
      )}
      {rack && name && (
        <>
          {rack.owner.bio && <p className={styles.bio}>{rack.owner.bio}</p>}
          <p>{text.count(rack.items.length)}</p>
          <ul role="list" className={styles.panel} data-finish={rack.finish}>
            {rack.items.slice(0, ports).map((item) => (
              <li key={item.id}>
                <span className={styles.cable} data-cable={item.app.cable} />
                <Icon name={item.app.category} />
                <span>{item.app.name}</span>
              </li>
            ))}
            {rack.items.length > ports && <li>{text.more(rack.items.length - ports)}</li>}
          </ul>
          <p>
            <Link to={`/@${rack.owner.handle}`} className={styles.link}>
              {text.link(name)}
            </Link>
          </p>
        </>
      )}
    </section>
  );
}
