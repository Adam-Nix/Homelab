import { useHydrated } from '~/components/hydration';
import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import { Link } from 'react-router';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { SummarisedErrors, TextField } from '~/components/Field';
import { ProblemHint } from '../auth/ProblemHint';
import { ErrorSummary } from '../auth/ErrorSummary';
import { messages } from './messages';
import { Section } from './Section';
import styles from './settings.module.css';

const text = messages.remove;

/** The reply was lost and nothing says either way. */
class Unsure extends Error {}

export function DeleteSection({ handle, onDeleted }: { handle: string; onDeleted: () => void }) {
  const [typed, setTyped] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const hydrated = useHydrated();
  const remove = useMutation({
    mutationFn: async () => {
      const api = await browserApi();
      try {
        await api.deleteAccount({ body: { confirmHandle: handle } });
      } catch (error) {
        // A refusal is an answer. Anything else may have deleted the account before the reply was lost.
        if (error instanceof ApiError && error.status < 500) throw error;
        const found = await (async () => {
          const { data } = await api.getSession();
          if (data.person) return 'kept';
          // Nobody signed in proves nothing, as sessions run out. A free handle does.
          return (await api.checkHandle({ params: { handle } })).data.available ? 'gone' : 'unsure';
        })().catch(() => 'unsure' as const);
        if (found === 'kept') throw error;
        if (found === 'unsure') throw new Unsure();
      }
    },
    onSuccess: onDeleted,
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setAttempt((count) => count + 1);
    const matches = typed.trim().replace(/^@/, '') === handle;
    setError(matches ? null : text.mismatch(handle));
    if (matches) remove.mutate();
  }

  return (
    <Section id="delete" title={text.title} danger>
      <p>{text.lead}</p>
      <ul className={styles.goes}>
        {text.goes.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <form ref={form} method="post" onSubmit={submit} noValidate>
        <SummarisedErrors value={error ? [error] : []}>
          <ErrorSummary
            errors={error ? [{ name: 'confirmHandle', message: error }] : []}
            form={form}
            attempt={attempt}
          />
          <TextField
            label={text.confirm(handle)}
            name="confirmHandle"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            readOnly={!hydrated}
            onChange={(event) => setTyped(event.target.value)}
            error={error}
          />
          {remove.error instanceof Unsure ? (
            <div role="alert">
              <Hint tone="error">
                {text.unsure} {/* A fresh page, so that it asks the service who is here. */}
                <Link reloadDocument to="/sign-in?next=%2Fsettings">
                  {text.signInToSee}
                </Link>
              </Hint>
            </div>
          ) : (
            remove.error && <ProblemHint error={remove.error} />
          )}
          <Button type="submit" look="danger" icon="remove" busy={remove.isPending} disabled={!hydrated}>
            {text.action}
          </Button>
        </SummarisedErrors>
      </form>
    </Section>
  );
}
