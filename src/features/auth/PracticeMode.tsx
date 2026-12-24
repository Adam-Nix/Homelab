import { useState } from 'react';
import { Link } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { readMockOutbox } from '~/api/mock-outbox';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import styles from './auth.module.css';
import { describeError } from './describe-error';
import { practiceMessages, samplePeople } from './practice-messages';
import { useEnter } from './session-change';

const text = practiceMessages;

/** What the sample service offers in place of a real inbox. Only shown while it is answering. */
export function PracticeMode({ link, next }: { link?: string | null; next?: string | null }) {
  const enter = useEnter();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  async function signInAs(handle: string) {
    setBusy(handle);
    setFailed(null);
    try {
      const api = await browserApi();
      const email = `${handle}@example.test`;
      await api.sendEmailLink({ body: { email, next: next ?? undefined } });
      const token = new URL((await readMockOutbox(email)) ?? '/', location.origin).searchParams.get('token');
      const { data } = await api.openEmailLink({ body: { token: token ?? '' } });
      await enter(data, next);
    } catch (error) {
      setFailed(describeError(error));
      setBusy(null);
    }
  }

  return (
    <section className={styles.practice} aria-labelledby="practice">
      <h2 id="practice">{text.title}</h2>
      {link !== undefined && (link ? <Link to={link}>{text.open}</Link> : <p>{text.none}</p>)}
      {link === undefined && (
        <>
          <p>{text.people}</p>
          <ul role="list" className={styles.row}>
            {samplePeople.map(({ handle, name }) => (
              <li key={handle}>
                <Button busy={busy === handle} onClick={() => void signInAs(handle)}>
                  {text.as(name)}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {failed && <Hint tone="error">{failed}</Hint>}
    </section>
  );
}
