import { Link } from 'react-router';
import type { Roundup } from '~/api/contract/account';
import type { PersonRef } from '~/api/contract/racks';
import { ButtonLink } from '~/components/Button';
import { State } from '~/components/Notice';
import { ChangeList, Panel } from '~/features/rack/RackLists';
import styles from './RoundupPage.module.css';
import { messages } from './messages';

interface PeopleProps {
  changed: Roundup['people'];
  followed: PersonRef[];
  muted: PersonRef[];
}

export function People({ changed, followed, muted }: PeopleProps) {
  const text = messages.people;
  const spokenFor = new Set([...changed.map(({ person }) => person), ...muted].map((one) => one.handle));
  const quiet = followed.filter((person) => !spokenFor.has(person.handle));
  return (
    <Panel title={text.title}>
      {followed.length === 0 && (
        <State
          icon="person"
          level={3}
          title={text.noneTitle}
          actions={
            <ButtonLink look="main" to="/explore" icon="explore">
              {text.find}
            </ButtonLink>
          }
        >
          <p>{text.none}</p>
        </State>
      )}
      {followed.length > 0 && changed.length === 0 && quiet.length === 0 && <p>{text.allMuted}</p>}
      {changed.map(({ person, changes }) => (
        <div key={person.handle} className={styles.person}>
          <h3>
            <Link to={`/@${person.handle}`}>{person.displayName}</Link>
          </h3>
          <ChangeList changes={changes} />
        </div>
      ))}
      {quiet.length > 0 && (
        <p className={styles.quiet}>{text.quiet(quiet.map((person) => person.displayName))}</p>
      )}
    </Panel>
  );
}
