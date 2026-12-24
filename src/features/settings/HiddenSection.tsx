import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { PersonRef } from '~/api/contract/racks';
import { keys, queries } from '~/api/queries';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { useToasts } from '~/components/Toasts';
import { ProblemHint } from '../auth/ProblemHint';
import { messages } from './messages';
import { Section } from './Section';
import styles from './settings.module.css';

const text = messages.hidden;
type Action = 'unblock' | 'unmute' | 'block' | 'mute';

export function HiddenSection() {
  const { data } = useSuspenseQuery(queries.hidden(browserApi));
  const client = useQueryClient();
  const { say } = useToasts();
  const heading = useRef<HTMLHeadingElement>(null);
  const hydrated = useHydrated();

  const change = useMutation({
    mutationFn: async ({ action, person }: { action: Action; person: PersonRef }) => {
      const api = await browserApi();
      const calls = {
        unblock: api.unblockPerson,
        unmute: api.unmutePerson,
        block: api.blockPerson,
        mute: api.mutePerson,
      };
      return calls[action]({ params: { handle: person.handle } });
    },
    onSuccess: (result, { action, person }) => {
      client.setQueryData(keys.hidden, result);
      // What this person may show up in has changed.
      void client.invalidateQueries({ queryKey: keys.rack(person.handle) });
      // These two only happen as an undo.
      if (action === 'block' || action === 'mute') {
        const again = action === 'block' ? text.blockedAgain : text.mutedAgain;
        say(again(person.displayName));
        return;
      }
      const undo = action === 'unblock' ? 'block' : 'mute';
      say(action === 'unblock' ? text.unblocked(person.displayName) : text.unmuted(person.displayName), {
        undo: () => change.mutate({ action: undo, person }),
      });
      // The button that was pressed has gone.
      heading.current?.focus();
    },
  });

  const list = (title: string, people: PersonRef[], none: string, action: 'unblock' | 'unmute') => (
    <div className={styles.people}>
      <h3>{title}</h3>
      {people.length === 0 ? (
        <p>{none}</p>
      ) : (
        <ul role="list">
          {people.map((person) => (
            <li key={person.handle}>
              <Link to={`/@${person.handle}`}>{person.displayName}</Link>
              <Button
                disabled={!hydrated}
                busy={change.isPending && change.variables.person.handle === person.handle}
                onClick={() => change.mutate({ action, person })}
              >
                {text[action](person.displayName)}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <Section id="hidden" title={text.title} ref={heading}>
      {list(text.blocked, data.data.blocked, text.noneBlocked, 'unblock')}
      {list(text.muted, data.data.muted, text.noneMuted, 'unmute')}
      {change.error && <ProblemHint error={change.error} />}
    </Section>
  );
}
