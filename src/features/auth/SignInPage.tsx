import { Suspense, useState, type SubmitEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '~/app/session';
import { useSite } from '~/app/site';
import { Button, ButtonLink } from '~/components/Button';
import { TextField } from '~/components/Field';
import { useHydrated } from '~/components/hydration';
import { lazyPart } from '~/components/lazy-part';
import { Hint } from '~/components/Notice';
import { AlreadyIn } from './AlreadyIn';
import { SentPlain } from './SentPlain';
import styles from './auth.module.css';
import { describeError } from './describe-error';
import { fieldValue, isEmail } from './field-value';
import { messages } from './messages';
import { signInMessages } from './sign-in-messages';
import { passkeysSupported } from './passkey-support';
import { PracticeMode } from './PracticeMode';
import { safePath, signUpPath } from './safe-path';
import { useEmailLink } from './use-email-link';
import { useFocusNext } from './use-focus-next';
import { usePasskeySignIn } from './use-passkey-sign-in';
import { useEnter } from './session-change';
import { signInLead } from './sign-in-reasons';
import { useWaitingWarning } from './use-waiting-warning';

const EmailSent = lazyPart(() => import('./EmailSent'), SentPlain);
const text = signInMessages;

export function SignInPage() {
  const [search] = useSearchParams();
  const next = search.get('next') ? safePath(search.get('next')) : null;
  const session = useSession();
  const { mock } = useSite();
  const hydrated = useHydrated();
  const passkeys = hydrated && passkeysSupported();
  const enter = useEnter();
  const waiting = useWaitingWarning(false);
  // Autofill starts only once the warning is up, so it cannot finish ahead of it.
  const autofill = passkeys && !session.person && waiting.ready;
  const passkey = usePasskeySignIn((signed) => enter(signed, next), autofill);
  const send = useEmailLink();
  const focusNext = useFocusNext();
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);

  if (session.person && !send.sent) {
    return <AlreadyIn name={session.person.displayName} next={next ?? '/my-homelab'} />;
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = fieldValue(event.currentTarget, 'email');
    setEmail(value);
    setInvalid(!isEmail(value));
    if (isEmail(value)) send.mutate({ email: value, next: next ?? undefined });
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{text.title}</h1>
        <p className={styles.lead}>{signInLead(search.get('why'))}</p>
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
          <div className={styles.panel}>
            {passkeys && (
              <>
                {waiting.warning}
                <Button
                  look="main"
                  icon="key"
                  busy={passkey.busy}
                  disabled={!waiting.ready}
                  onClick={() => void passkey.start()}
                >
                  {text.passkey}
                </Button>
                <p>{text.passkeyHint}</p>
                <div role="status" className={styles.status}>
                  {passkey.note && (
                    <Hint tone={passkey.note.failed ? 'error' : 'quiet'}>{passkey.note.text}</Hint>
                  )}
                </div>
              </>
            )}
            <form
              method="post"
              className={passkeys ? `${styles.form} ${styles.divided}` : styles.form}
              onSubmit={submit}
              noValidate
            >
              {passkeys && <h2>{text.or}</h2>}
              <TextField
                label={text.email}
                name="email"
                type="email"
                autoComplete="username webauthn"
                autoCapitalize="none"
                spellCheck={false}
                defaultValue={email}
                readOnly={!hydrated}
                error={invalid ? messages.signUp.errors.email : null}
              />
              <Button type="submit" icon="mail" busy={send.isPending} disabled={!hydrated}>
                {text.send}
              </Button>
              {send.error && <Hint tone="error">{describeError(send.error)}</Hint>}
              <noscript>
                <p>{messages.needsScript}</p>
              </noscript>
            </form>
          </div>
        )}
      </div>
      <div className={styles.aside}>
        <p>{text.aside}</p>
        {!send.sent && (
          <div className={styles.newHere}>
            <p>{text.newHere}</p>
            <ButtonLink to={signUpPath(next)}>{text.create}</ButtonLink>
          </div>
        )}
        {mock && !send.sent && <PracticeMode next={next} />}
      </div>
    </div>
  );
}
