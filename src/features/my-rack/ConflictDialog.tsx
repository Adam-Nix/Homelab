import { useState } from 'react';
import type { MyRack } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { Hint } from '~/components/Notice';
import {
  categoryNames,
  finishNames,
  hardwareNames,
  reasonNames,
  systemNames,
  visibilityNames,
} from '~/messages/vocabulary';
import type { MyRackState } from '~/offline/rack-edit';
import styles from './ConflictDialog.module.css';
import { messages } from './messages';

const text = messages.conflict;

interface ConflictDialogProps {
  conflict: NonNullable<MyRackState['conflict']>;
  onResolve: MyRackState['resolveConflict'];
  onClose: () => void;
}

/** Both versions side by side, and one button for each. */
export function ConflictDialog({ conflict, onResolve, onClose }: ConflictDialogProps) {
  const [busy, setBusy] = useState<'mine' | 'theirs' | null>(null);
  const [failed, setFailed] = useState(false);

  const keep = async (which: 'mine' | 'theirs') => {
    setBusy(which);
    setFailed(false);
    try {
      await onResolve(which);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog title={text.title} onClose={onClose}>
      <p>{text.body}</p>
      <div className={styles.versions}>
        <Version title={text.mine} rack={conflict.mine} />
        <Version title={text.theirs} rack={conflict.theirs} />
      </div>
      {failed && <Hint tone="error">{text.failed}</Hint>}
      <div className={styles.choices}>
        <Button look="main" busy={busy === 'mine'} onClick={() => void keep('mine')}>
          {text.keepMine}
        </Button>
        <Button busy={busy === 'theirs'} onClick={() => void keep('theirs')}>
          {text.keepTheirs}
        </Button>
      </div>
    </Dialog>
  );
}

/** Someone's own app is only what they said about it, so that is shown too. */
const about = ({ slug, category, summary }: MyRack['items'][number]['app']) =>
  slug === null && [categoryNames[category], summary].filter(Boolean).join('. ');

const describe = ({ kind, system, memoryGb, storageTb }: MyRack['hardware'][number]) =>
  [
    hardwareNames[kind],
    systemNames[system],
    memoryGb !== null && text.memory(memoryGb),
    storageTb !== null && text.storage(storageTb),
  ]
    .filter(Boolean)
    .join(', ');

/** Everything a change can touch, so that two versions only look alike when they are. */
function Version({ title, rack }: { title: string; rack: MyRack }) {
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
          <dd key={host.id}>{describe(host)}</dd>
        ))}
      </dl>
    </section>
  );
}
