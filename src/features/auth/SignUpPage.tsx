import { type SubmitEvent, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useSession } from '~/app/session';
import { Button } from '~/components/Button';
import { TextField } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { Hint } from '~/components/Notice';
import { AlreadyIn } from './AlreadyIn';
import styles from './auth.module.css';
import { registerPasskey } from './ceremonies';
import { describeError, isTaken } from './describe-error';
import { EmailSent } from './EmailSent';
import { fieldValue, isEmail } from './field-value';
import { ErrorSummary, type FieldError } from './ErrorSummary';
import { messages } from './messages';
import { alreadyRegistered, passkeysSupported, wasCancelled } from './passkey';
import { safePath } from './safe-path';
import { useEmailLink } from './use-email-link';
import { useFocusNext } from './use-focus-next';
import { useEnter } from './session-change';
import { WhoFields, useWho } from './WhoFields';

const text = messages.signUp;

export function SignUpPage() {
  const [search] = useSearchParams();
  const inviteCode = search.get('invite') ?? undefined;
  const next = search.get('next') ? safePath(search.get('next')) : undefined;
  const session = useSession();
  const hydrated = useHydrated();
  const passkeys = hydrated && passkeysSupported();
  const enter = useEnter();
  const send = useEmailLink();
  const focusNext = useFocusNext();
  const who = useWho();
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);
  const [email, setEmail] = useState('');

  if (session.person && !send.sent && !busy) {
    return <AlreadyIn name={session.person.displayName} next={next ?? '/my-rack'} />;
  }

  const errorFor = (name: string) => errors.find((one) => one.name === name)?.message ?? null;
  const fail = (list: FieldError[]) => {
    setErrors(list);
    setAttempt((count) => count + 1);
  };
  const refused = (error: unknown) => {
    if (isTaken(error)) fail([{ name: 'handle', message: text.errors.taken }]);
    else setNote({ text: describeError(error), failed: true });
  };

  async function withPasskey() {
    setNote(null);
    const problems = who.problems();
    fail(problems);
    if (problems.length > 0) return;
    setBusy(true);
    try {
      await enter(await registerPasskey(who.value, inviteCode), next);
    } catch (error) {
      setBusy(false);
      if (wasCancelled(error)) setNote({ text: text.cancelled, failed: false });
      else if (alreadyRegistered(error)) setNote({ text: text.already, failed: true });
      else refused(error);
    }
  }

  function withEmail(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = fieldValue(event.currentTarget, 'email');
    setEmail(value);
    setNote(null);
    const problems = who.problems();
    if (!isEmail(value)) problems.push({ name: 'email', message: text.errors.email });
    fail(problems);
    if (problems.length > 0) return;
    send.mutate({ email: value, next, signUp: { ...who.value, inviteCode } }, { onError: refused });
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{text.title}</h1>
        <p className={styles.lead}>{text.lead}</p>
        {inviteCode && <p className={styles.strong}>{text.invited}</p>}
      </header>
      <div className={styles.column}>
        {send.sent ? (
          <EmailSent
            send={send}
            sent={send.sent}
            onChangeAddress={() => {
              send.reset();
              focusNext(() => document.querySelector('input[name="email"]'));
            }}
          />
        ) : (
          <form ref={form} method="post" className={styles.panel} onSubmit={withEmail} noValidate>
            <ErrorSummary errors={errors} form={form} attempt={attempt} />
            <WhoFields who={who} errorFor={errorFor} />
            {passkeys && (
              <div className={`${styles.form} ${styles.divided}`}>
                <h2>{text.passkeyTitle}</h2>
                <p>{text.passkeyText}</p>
                <Button look="main" icon="key" busy={busy} onClick={() => void withPasskey()}>
                  {text.passkey}
                </Button>
              </div>
            )}
            <div role="status" className={styles.status}>
              {note && <Hint tone={note.failed ? 'error' : 'quiet'}>{note.text}</Hint>}
            </div>
            <div className={`${styles.form} ${styles.divided}`}>
              <h2>{text.emailTitle}</h2>
              {hydrated && !passkeys && <p>{text.noPasskey}</p>}
              <TextField
                label={text.email}
                hint={text.emailHint}
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                defaultValue={email}
                error={errorFor('email')}
              />
              <Button type="submit" icon="mail" busy={send.isPending} disabled={!hydrated}>
                {text.send}
              </Button>
              <noscript>
                <p>{messages.needsScript}</p>
              </noscript>
            </div>
          </form>
        )}
      </div>
      <div className={styles.aside}>
        <p>
          {text.haveAccount} <Link to="/sign-in">{text.signIn}</Link>
        </p>
      </div>
    </div>
  );
}
