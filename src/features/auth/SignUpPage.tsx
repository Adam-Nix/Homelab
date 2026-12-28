import { Suspense, useRef, useState, type SubmitEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useSession } from '~/app/session';
import { Button } from '~/components/Button';
import { SummarisedErrors, TextField } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { lazyPart } from '~/components/lazy-part';
import { Hint } from '~/components/Notice';
import { AlreadyInPlain } from './AlreadyInPlain';
import { SentPlain } from './SentPlain';
import styles from './auth.module.css';
import { describeError, isTaken } from './describe-error';
import { fieldValue, isEmail } from './field-value';
import { ErrorSummary, type FieldError } from './ErrorSummary';
import { messages } from './messages';
import { alreadyRegistered, passkeysSupported, wasCancelled } from './passkey-support';
import { safePath } from './safe-path';
import { useEmailLink } from './use-email-link';
import { useFocusNext } from './use-focus-next';
import { useEnter } from './session-change';
import { useWaitingWarning } from './use-waiting-warning';
import { SaveAnyway } from '../privacy-check/PrivacyNotice';
import { WhoFields, useWho } from './WhoFields';

const EmailSent = lazyPart(() => import('./EmailSent'), SentPlain);
// Without it the page is only short of a line about the practice rack.
const DraftNote = lazyPart(
  () => import('./DraftNote'),
  () => null,
);
// Hardly anyone arrives here signed in.
const AlreadyIn = lazyPart<{ name: string; next: string }>(
  () => import('./AlreadyIn').then((found) => ({ default: found.AlreadyIn })),
  AlreadyInPlain,
);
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
  const waiting = useWaitingWarning(true);
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);
  const [email, setEmail] = useState('');
  const [way, setWay] = useState<'passkey' | 'email'>('email');

  if (session.person && !send.sent && !busy) {
    return (
      <Suspense>
        <AlreadyIn name={session.person.displayName} next={next ?? '/my-homelab'} />
      </Suspense>
    );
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

  /** `accept` is set once someone has chosen to keep a name that looked private. */
  const passkeySend = async (accept: true | undefined) => {
    // Comes with the first use, to keep what a visitor downloads small.
    const { registerPasskey } = await import('./ceremonies');
    return enter(await registerPasskey({ ...who.value, acceptPrivacyWarning: accept }, inviteCode), next);
  };
  const emailSend = (value: string) => (accept: true | undefined) =>
    send.mutateAsync({
      email: value,
      next,
      signUp: { ...who.value, inviteCode, acceptPrivacyWarning: accept },
    });

  async function withPasskey() {
    setWay('passkey');
    setNote(null);
    const problems = who.problems();
    fail(problems);
    if (problems.length > 0) return;
    setBusy(true);
    try {
      if (!(await who.privacy.save(passkeySend))) held();
    } catch (error) {
      notMade(error);
    }
  }

  const notMade = (error: unknown) => {
    setBusy(false);
    if (wasCancelled(error)) setNote({ text: text.cancelled, failed: false });
    else if (alreadyRegistered(error)) setNote({ text: text.already, failed: true });
    else refused(error);
  };
  const held = () => {
    setBusy(false);
    setAttempt((count) => count + 1);
  };

  /** What is in the form now, or null once its problems have been pointed out. */
  function readEmail() {
    const value = form.current ? fieldValue(form.current, 'email') : '';
    setEmail(value);
    const problems = who.problems();
    if (!isEmail(value)) problems.push({ name: 'email', message: text.errors.email });
    fail(problems);
    return problems.length > 0 ? null : value;
  }

  function withEmail(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setWay('email');
    setNote(null);
    const value = readEmail();
    if (value === null) return;
    who.privacy.save(emailSend(value)).then((sent) => {
      if (!sent) held();
    }, refused);
  }

  // "Save anyway" goes the way that was held back, with what the fields say when it is pressed.
  async function anyway(accept: true | undefined) {
    if (way === 'passkey') {
      const problems = who.problems();
      fail(problems);
      if (problems.length === 0) await passkeySend(accept).catch(notMade);
    } else {
      const value = readEmail();
      if (value !== null) await emailSend(value)(accept).catch(refused);
    }
  }
  const nameError = who.privacy.error;
  const listed = nameError ? [...errors, { name: 'displayName', message: nameError }] : errors;
  // The handle’s own check can answer after the press, and its field is red then too.
  const late = who.state === 'taken' && listed.length > 0 && !errorFor('handle');
  const summary = late
    ? [
        ...listed.filter((one) => one.name !== 'email'),
        { name: 'handle', message: text.errors.taken },
        ...listed.filter((one) => one.name === 'email'),
      ]
    : listed;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{text.title}</h1>
        <p className={styles.lead}>{text.lead}</p>
        {inviteCode && <p className={styles.strong}>{text.invited}</p>}
        {/* Only the browser knows about it. */}
        <Suspense>{hydrated && <DraftNote />}</Suspense>
      </header>
      <div className={styles.column}>
        {send.sent ? (
          <Suspense>
            <EmailSent
              send={send}
              sent={send.sent}
              onChangeAddress={() => {
                send.reset();
                focusNext(() => document.querySelector('input[name="email"]'));
              }}
            />
          </Suspense>
        ) : (
          <form ref={form} method="post" className={styles.panel} onSubmit={withEmail} noValidate>
            <SummarisedErrors value={summary.map((one) => one.message)}>
              <ErrorSummary errors={summary} form={form} attempt={attempt} />
              <WhoFields who={who} errorFor={errorFor} />
              <SaveAnyway privacy={who.privacy} send={anyway} busy={busy || send.isPending} />
              {passkeys && (
                <div className={`${styles.form} ${styles.divided}`}>
                  <h2>{text.passkeyTitle}</h2>
                  <p>{text.passkeyText}</p>
                  {waiting.warning}
                  <Button
                    look="main"
                    icon="key"
                    busy={busy}
                    disabled={!waiting.ready}
                    onClick={() => void withPasskey()}
                  >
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
                  readOnly={!hydrated}
                  error={errorFor('email')}
                />
                <Button type="submit" icon="mail" busy={send.isPending} disabled={!hydrated}>
                  {text.send}
                </Button>
                <noscript>
                  <p>{messages.needsScript}</p>
                </noscript>
              </div>
            </SummarisedErrors>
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
