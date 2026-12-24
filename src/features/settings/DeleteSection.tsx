import { useHydrated } from '~/components/hydration';
import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useRef, useState } from 'react';
import { browserApi } from '~/api/browser-client';
import { ApiError } from '~/api/errors';
import { Button } from '~/components/Button';
import { TextField } from '~/components/Field';
import { ProblemHint } from '../auth/ProblemHint';
import { ErrorSummary } from '../auth/ErrorSummary';
import { messages } from './messages';
import { Section } from './Section';
import styles from './settings.module.css';

const text = messages.remove;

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
        const now = await api.getSession().catch(() => null);
        if (!now || now.data.person) throw error;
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
          onChange={(event) => setTyped(event.target.value)}
          error={error}
        />
        {remove.error && <ProblemHint error={remove.error} />}
        <Button type="submit" look="danger" icon="remove" busy={remove.isPending} disabled={!hydrated}>
          {text.action}
        </Button>
      </form>
    </Section>
  );
}
