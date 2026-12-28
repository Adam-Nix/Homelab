import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import type { MyRack } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { Hint } from '~/components/Notice';
import { Bone, Skeleton } from '~/components/Skeleton';
import { categoryNames, finishNames, reasonNames, visibilityNames } from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import styles from './ConflictDialog.module.css';
import { machineLabels } from '~/messages/machines';
import { describeHardware } from './describe-hardware';
import { messages } from './messages';

const text = messages.conflict;

const without = { default: () => null };
const patience = 3000;

/**
 * Fetched only when there is something to compare. If that fails or takes too long, both versions
 * still show in full. It never comes in late, as it would move a button that is being pressed.
 */
const Differences = lazy(() =>
  Promise.race([
    import('./Differences').catch(() => without),
    new Promise<typeof without>((resolve) => setTimeout(() => resolve(without), patience)),
  ]),
);

interface ConflictDialogProps {
  conflict: NonNullable<MyRackState['conflict']>;
  onResolve: MyRackState['resolveConflict'];
  onClose: () => void;
  /** Where to sign in, when the session ended before a choice was made. */
  signIn?: string | null;
}

/** Both versions side by side, and one button for each. */
export function ConflictDialog({ conflict, onResolve, onClose, signIn }: ConflictDialogProps) {
  const [first] = useState(conflict.id);
  const [busy, setBusy] = useState<'mine' | 'theirs' | null>(null);
  const [failed, setFailed] = useState(false);

  const keep = async (which: 'mine' | 'theirs') => {
    setBusy(which);
    setFailed(false);
    try {
      await onResolve(which, conflict.id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog title={text.title} onClose={onClose}>
      <Suspense fallback={<Comparing />}>
        <div className={styles.content}>
          <p>{text.body}</p>
          <Differences mine={conflict.mine} theirs={conflict.theirs} />
          <div className={styles.versions}>
            <Version title={text.mine} rack={conflict.mine} />
            <Version title={text.theirs} rack={conflict.theirs} />
          </div>
          {/* Stays at the foot of the dialog, however long the two versions are. */}
          <div className={styles.choices}>
            {failed && <Hint tone="error">{text.failed}</Hint>}
            <div role="alert">{conflict.id !== first && <Hint tone="warning">{text.changed}</Hint>}</div>
            {signIn && (
              <div role="alert">
                <Hint tone="warning">{messages.sync.signInNeeded}</Hint>
                <Link to={signIn}>{messages.sync.signIn}</Link>
              </div>
            )}
            <Button look="main" busy={busy === 'mine'} onClick={() => void keep('mine')}>
              {text.keepMine}
            </Button>
            <Button busy={busy === 'theirs'} onClick={() => void keep('theirs')}>
              {text.keepTheirs}
            </Button>
          </div>
        </div>
      </Suspense>
    </Dialog>
  );
}

const Comparing = () => (
  <Skeleton label={text.comparing}>
    <Bone />
    <Bone />
    <Bone length="half" />
  </Skeleton>
);

/** Someone's own app is only what they said about it, so that is shown too. */
const about = ({ slug, category, summary }: MyRack['items'][number]['app']) =>
  slug === null && [categoryNames[category], summary].filter(Boolean).join('. ');

/** Everything a change can touch, so that two versions only look alike when they are. */
function Version({ title, rack }: { title: string; rack: MyRack }) {
  const labels = machineLabels(rack.hardware);
  return (
    <section className={styles.version}>
      <h3>{title}</h3>
      <h4>{text.apps}</h4>
      {rack.items.length === 0 ? (
        <p>{text.noApps}</p>
      ) : (
        <ol>
          {rack.items.map((item) => (
            <li key={item.id}>
              <strong>{item.app.name}</strong>
              {about(item.app) && <span>{about(item.app)}</span>}
              {item.note && <span>{item.note}</span>}
              {item.hostId && labels.has(item.hostId) && <span>{labels.get(item.hostId)}</span>}
            </li>
          ))}
        </ol>
      )}
      <h4>{text.stopped}</h4>
      {rack.stopped.length === 0 ? (
        <p>{text.noStopped}</p>
      ) : (
        <ul>
          {rack.stopped.map(({ id, app, reason, note, movedTo }) => (
            <li key={id}>
              <strong>{app.name}</strong>
              {reason && <span>{reasonNames[reason]}</span>}
              {note && <span>{note}</span>}
              {movedTo && <span>{messages.stopped.movedTo(movedTo.name)}</span>}
            </li>
          ))}
        </ul>
      )}
      <dl>
        <dt>{text.visibility}</dt>
        <dd>{visibilityNames[rack.visibility]}</dd>
        <dt>{text.finish}</dt>
        <dd>{finishNames[rack.finish]}</dd>
        <dt>{text.hardware}</dt>
        {rack.hardware.length === 0 && <dd>{text.noHardware}</dd>}
        {rack.hardware.map((host) => (
          <dd key={host.id}>{describeHardware(host)}</dd>
        ))}
      </dl>
    </section>
  );
}
