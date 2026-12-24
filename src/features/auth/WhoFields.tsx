import { useState } from 'react';
import { useSite } from '~/app/site';
import { TextField } from '~/components/Field';
import { Hint } from '~/components/Notice';
import styles from './auth.module.css';
import type { FieldError } from './ErrorSummary';
import { isHandle, suggestHandle } from './handle';
import { messages } from './messages';
import { type HandleState, useHandleCheck } from './use-handle-check';

const text = messages.signUp;

/** The two things every account needs, asked once whichever way it is made. */
export function useWho() {
  const [displayName, setDisplayName] = useState('');
  const [typed, setTyped] = useState<string | null>(null);
  // Until someone edits the handle, it follows the name.
  const handle = typed ?? suggestHandle(displayName);
  const state = useHandleCheck(handle);

  return {
    displayName,
    handle,
    state,
    setDisplayName,
    setHandle: setTyped,
    value: { displayName: displayName.trim(), handle },
    problems(): FieldError[] {
      const list: FieldError[] = [];
      const length = displayName.trim().length;
      if (length < 2 || length > 40) list.push({ name: 'displayName', message: text.errors.name });
      if (!isHandle(handle)) list.push({ name: 'handle', message: text.errors.handle });
      else if (state === 'taken') list.push({ name: 'handle', message: text.errors.taken });
      return list;
    },
  };
}

const status = (state: HandleState, handle: string) =>
  state === 'checking'
    ? text.checking
    : state === 'free'
      ? text.free(handle)
      : state === 'failed'
        ? text.notChecked
        : null;

export function WhoFields({
  who,
  errorFor,
}: {
  who: ReturnType<typeof useWho>;
  errorFor: (name: string) => string | null;
}) {
  const { origin } = useSite();
  return (
    <div className={styles.form}>
      <TextField
        label={text.name}
        hint={text.nameHint}
        name="displayName"
        autoComplete="nickname"
        maxLength={40}
        value={who.displayName}
        onChange={(event) => who.setDisplayName(event.target.value)}
        error={errorFor('displayName')}
      />
      <TextField
        label={text.handle}
        hint={text.handleHint(origin)}
        name="handle"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={30}
        value={who.handle}
        onChange={(event) => who.setHandle(event.target.value.toLowerCase())}
        error={who.state === 'taken' ? text.errors.taken : errorFor('handle')}
      />
      <div role="status" className={styles.status}>
        {status(who.state, who.handle) && <Hint>{status(who.state, who.handle)}</Hint>}
      </div>
    </div>
  );
}
