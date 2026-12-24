import { type SyntheticEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '~/components/Button';
import { useHydrated } from '~/components/hydration';
import { TextField } from '~/components/Field';
import styles from './ChangeSides.module.css';
import { comparePath, handlePattern, readHandle } from './handles';
import { messages } from './messages';

/**
 * Either side can be changed. Without script the form goes to the same page with
 * the handles in the query, and the server sends the reader on.
 */
export function ChangeSides({ a, b }: { a: string; b: string }) {
  const navigate = useNavigate();
  const [bad, setBad] = useState({ a: false, b: false });
  const text = messages.change;
  // Without script the browser checks the fields; with it, the errors are written under them.
  const hydrated = useHydrated();

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    // FormData gives strings for text fields, and only text fields are here.
    const first = readHandle(values.get('a') as string);
    const second = readHandle(values.get('b') as string);
    setBad({ a: !first, b: !second });
    if (first && second) void navigate(comparePath(first, second));
    else form.querySelector<HTMLInputElement>(`[name="${first ? 'b' : 'a'}"]`)?.focus();
  };

  const field = (name: 'a' | 'b', label: string, value: string) => (
    <TextField
      label={label}
      name={name}
      defaultValue={value}
      error={bad[name] ? text.invalid : null}
      required
      pattern={handlePattern}
      title={text.invalid}
      autoCapitalize="none"
      autoComplete="off"
      spellCheck={false}
    />
  );

  return (
    <section className={styles.change} aria-labelledby="change">
      <h2 id="change">{text.title}</h2>
      <form method="get" noValidate={hydrated} onSubmit={submit}>
        {field('a', text.first, a)}
        {field('b', text.second, b)}
        <Button type="submit" look="main" icon="compare">
          {text.submit}
        </Button>
      </form>
    </section>
  );
}
