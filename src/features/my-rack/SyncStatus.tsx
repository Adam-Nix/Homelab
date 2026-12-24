import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { signInPath } from '~/app/session';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import { useOnline } from '~/features/add-app/use-online';
import type { MyRackState } from '~/offline/rack-edit';
import { ConflictDialog } from './ConflictDialog';
import { Refused } from './Refused';
import styles from './panels.module.css';
import { messages } from './messages';

const text = messages.sync;

/** True once `on` has stayed true for that long. */
function useLasting(on: boolean, milliseconds: number) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setLong(true), milliseconds);
    return () => {
      clearTimeout(timer);
      setLong(false);
    };
  }, [on, milliseconds]);
  return on && long;
}

type Told = 'nothing' | 'waiting' | 'sent';

/**
 * What has been said, after this drawing of the line. Asked again with its own
 * answer it must give the same one, or drawing would never stop.
 */
function remember(told: Told, now: { held: boolean; unsendable: boolean; waiting: number }): Told {
  // Nothing may be called sent while something was turned down or is still to be chosen.
  if (now.unsendable) return 'nothing';
  if (now.held) return 'waiting';
  return told === 'waiting' && now.waiting === 0 ? 'sent' : told;
}

/** Whether what you see has reached the service, and what to do when it can't. */
export function SyncStatus({ state }: { state: MyRackState }) {
  const { waiting, syncing, conflict, savedAt, refused, stuck } = state;
  const { pathname } = useLocation();
  const online = useOnline();
  const slow = useLasting(waiting > 0 || syncing, 1000);
  // Closing the dialog puts the question aside; it can be opened again from the line below.
  // Kept as the version of the other rack, so that only a newer one asks again unprompted.
  const [aside, setAside] = useState<string | null>(null);
  const [chosen, setChosen] = useState(false);
  /** What a button just did, since the thing it was on has gone. */
  const [done, setDone] = useState('');
  const line = useRef<HTMLParagraphElement>(null);

  // The dialog and its button go once the choice is made, so focus comes here.
  useEffect(() => {
    if (chosen && !conflict) line.current?.focus();
  }, [chosen, conflict]);

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(''), 8000);
    return () => clearTimeout(timer);
  }, [done]);

  // A change that goes straight through is not worth a mention.
  const news = !online || refused.length > 0 || slow;
  /*
   * Once told that changes are waiting, the person hears nothing more until the
   * number changes or they are sent: retries would otherwise repeat it each time.
   */
  const [told, setTold] = useState<Told>('nothing');
  const held = waiting > 0 && (told === 'waiting' || (news && !syncing));
  const unsendable = refused.length > 0 || Boolean(conflict) || Boolean(stuck);
  const next = remember(told, { held, unsendable, waiting });
  if (next !== told) setTold(next);
  const status = held
    ? text.waiting(waiting)
    : syncing
      ? news && text.sending
      : told === 'sent' && waiting === 0 && text.sent;

  return (
    <div className={styles.stack}>
      <SavedCopy savedAt={savedAt} />
      {/* Always on the page and a line high, so that nothing moves when it has something to say. */}
      <p role="status" className={styles.line} ref={line} tabIndex={-1}>
        {[done, chosen && !conflict && !status ? text.sorted : status].filter(Boolean).join(' ')}
      </p>
      <div aria-live="polite" className={styles.refused}>
        {refused.map((refusal) => (
          <Refused
            key={refusal.key}
            refusal={refusal}
            onDismiss={() => {
              setDone(text.dismissed);
              line.current?.focus();
              state.dismissRefusal(refusal.key);
            }}
          />
        ))}
        {stuck && (
          <Refused
            refusal={stuck.change}
            action={text.discard}
            onDismiss={() => {
              setDone(text.discarded);
              line.current?.focus();
              void stuck.discard()?.then((read) => read && setDone(text.discardedRead));
            }}
          />
        )}
      </div>
      {state.signInNeeded && (
        <div className={styles.panel}>
          <Hint tone="warning">{text.signInNeeded}</Hint>
          <Link className={styles.link} to={signInPath(pathname)}>
            {text.signIn}
          </Link>
        </div>
      )}
      {!state.keptAfterReload && <Hint tone="warning">{text.notKept}</Hint>}
      {conflict && (
        <div className={styles.panel}>
          <Hint tone="warning">{text.conflict}</Hint>
          <div>
            <Button look="main" onClick={() => setAside(null)}>
              {text.choose}
            </Button>
          </div>
        </div>
      )}
      {conflict && aside !== conflict.theirs.updatedAt && (
        <ConflictDialog
          conflict={conflict}
          onResolve={(keep, shown) => {
            setChosen(true);
            return state.resolveConflict(keep, shown);
          }}
          signIn={state.signInNeeded ? signInPath(pathname) : null}
          onClose={() => setAside(conflict.theirs.updatedAt)}
        />
      )}
    </div>
  );
}
