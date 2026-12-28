import { useSuspenseQuery } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import type { Roundup } from '~/api/contract/account';
import { queries } from '~/api/queries';
import { ButtonLink } from '~/components/Button';
import { SavedCopy } from '~/components/SavedCopy';
import { Time } from '~/components/Time';
import { FollowedApps, Trend } from './Figures';
import { People } from './People';
import styles from './RoundupPage.module.css';
import { messages } from './messages';

const week = 7 * 86_400_000;
const shift = (iso: string, by: number) => new Date(Date.parse(iso) + by).toISOString();

export function RoundupPage() {
  const { data: result } = useSuspenseQuery(queries.roundup(browserApi));
  const { data: following } = useSuspenseQuery(queries.following(browserApi));
  const { data: rack } = useSuspenseQuery(queries.myRack(browserApi));
  const { data: hidden } = useSuspenseQuery(queries.hidden(browserApi));
  const roundup = result.data;
  const { similarSetups, added, leaving } = roundup;
  const mine = new Set(rack.data.items.map((item) => item.app.id));
  const counted = similarSetups.status === 'ok';
  const people = (
    <div className={styles.column}>
      <People changed={roundup.people} followed={following.data.people} muted={hidden.data.muted} />
      <FollowedApps apps={roundup.followedApps} mine={mine} />
    </div>
  );

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{messages.title}</h1>
        {/* The service ends the week at midnight, so the last day it covers is the one before. */}
        <p>
          {messages.covers} <Time iso={roundup.weekStart} /> {messages.to}{' '}
          <Time iso={shift(roundup.weekEnd, -1)} />
        </p>
      </header>
      <SavedCopy savedAt={result.savedAt} />
      <div className={styles.columns}>
        {/* While there are too few homelabs to count, the people you follow are the page. */}
        {!counted && people}
        <div className={styles.column}>
          {counted && (
            <section className={styles.plate} aria-labelledby="similar">
              <h2 id="similar" className="visuallyHidden">
                {messages.similar.title}
              </h2>
              <p className={styles.headline}>
                <strong>{similarSetups.value}</strong> {messages.similar.count(similarSetups.value)}
              </p>
              <p className={styles.how}>{messages.similar.how}</p>
            </section>
          )}
          {added.status === 'ok' && <Trend words={messages.added} trend={added} mine={mine} />}
          {leaving.status === 'ok' && <Trend words={messages.leaving} trend={leaving} mine={mine} />}
          <NotCounted roundup={roundup} mine={mine} />
        </div>
        {counted && people}
      </div>
      <p className={styles.end}>
        {messages.end} <Time iso={shift(roundup.weekEnd, week)} />.
      </p>
    </div>
  );
}

/** Everything too few racks back, said in one place with the minimum, once. */
function NotCounted({ roundup, mine }: { roundup: Roundup; mine: Set<string> }) {
  const { similarSetups, followedApps } = roundup;
  const text = messages.short;
  const short = followedApps.flatMap(({ app, addedBy }) =>
    addedBy.status === 'ok' ? [] : [{ id: app.id, name: app.name, minimum: addedBy.minimum }],
  );
  const minimum = similarSetups.status === 'ok' ? short[0]?.minimum : similarSetups.minimum;
  if (minimum === undefined) return null;
  const noneSimilar = similarSetups.status !== 'ok';
  const empty = noneSimilar && mine.size === 0;
  return (
    <section className={styles.short}>
      <h2>{text.title}</h2>
      <p>{noneSimilar ? text.later(minimum) : text.rule(minimum)}</p>
      {empty && <p>{text.emptyRack}</p>}
      {short.length > 0 && (
        <p>
          {text.apps(
            short.map((one) => one.name),
            short.some((one) => mine.has(one.id)),
          )}
        </p>
      )}
      {empty && (
        <ButtonLink to="/my-homelab/add" icon="add">
          {text.add}
        </ButtonLink>
      )}
    </section>
  );
}
