import { Link } from 'react-router';
import type { Notification } from '~/api/contract/account';
import type { PersonRef } from '~/api/contract/racks';
import { Icon, type IconName } from '~/components/Icon';
import { Time } from '~/components/Time';
import styles from './NotificationsPage.module.css';
import { messages } from './messages';

const icons: Record<Notification['kind'], IconName> = {
  followed: 'person',
  copied: 'rack',
  'invite-used': 'mail',
};

const Person = ({ person }: { person: PersonRef }) => (
  <Link to={`/@${person.handle}`}>{person.displayName}</Link>
);

/** "A", "A and B", or "A and 2 others": the first name, then how many more. */
function Who({ people, othersCount }: Pick<Notification, 'people' | 'othersCount'>) {
  const [first, second] = people;
  const rest = people.length - 1 + othersCount;
  if (!first) return null;
  return (
    <>
      <Person person={first} />
      {rest > 0 && ` ${messages.and} `}
      {rest === 1 && second ? <Person person={second} /> : rest > 0 && messages.others(rest)}
    </>
  );
}

export function Entry({ entry }: { entry: Notification }) {
  const { kind, people, othersCount, app, at, read } = entry;
  // With more than two, only the first is in the sentence. The rest the service named follow it.
  const named = people.length - 1 + othersCount > 1 ? people.slice(1) : [];
  return (
    <li className={styles.entry} data-unread={!read || undefined}>
      <span className={styles.plate}>
        <Icon name={icons[kind]} />
      </span>
      <div className={styles.words}>
        <p>
          {!read && <span className={styles.new}>{messages.unread}</span>}{' '}
          <Who people={people} othersCount={othersCount} /> {messages.did[kind](app?.name ?? null)}
        </p>
        {named.length > 0 && (
          <p className={styles.also}>
            {messages.also}{' '}
            {named.map((person, index) => (
              <span key={person.handle}>
                {index > 0 && ', '}
                <Person person={person} />
              </span>
            ))}
            {/* The service names a few. The rest are in the count above, so they are counted here too. */}
            {othersCount > 0 && ` ${messages.andMore(othersCount)}`}
          </p>
        )}
        <p className={styles.when}>
          <Time iso={at} format="full" />
        </p>
      </div>
    </li>
  );
}
