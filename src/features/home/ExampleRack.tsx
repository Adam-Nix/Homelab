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
/** Ports to a row at each width, matching the stylesheet. */
const rows = [8, 4, 2];

/** A real rack to look at, laid out as a patch panel with a labelled port for each app. */
export function ExampleRack() {
  const { data, error, isFetching, refetch } = useQuery(homeQueries.example(browserApi));
  // No such rack on this service, so there is no example to offer.
  if (error instanceof ApiError && error.status === 404) return null;
  const rack = data?.data;
  // Without the sample people, the handle belongs to whoever took it.
  if (rack && !rack.owner.sample) return null;
  const name = rack?.owner.displayName;
  const count = rack?.items.length ?? 0;
  const spare = (row: number) => (row - (count % row)) % row;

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
            {rack.items.map((item) => (
              <li key={item.id}>
                <span className={styles.cable} data-cable={item.app.cable} />
                <Icon name={item.app.category} />
                <span>{item.app.name}</span>
              </li>
            ))}
            {/* Blank ports finish the last row, however many there are to a row. */}
            {Array.from({ length: spare(8) }, (_, index) => (
              <li
                key={index}
                className={styles.blank}
                data-rows={rows.filter((row) => index < spare(row)).join(' ')}
                aria-hidden="true"
              />
            ))}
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
