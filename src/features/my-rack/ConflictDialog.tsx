import { useState } from 'react';
import type { MyRack } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { Dialog } from '~/components/Dialog';
import { Hint } from '~/components/Notice';
import { finishNames, hardwareNames, visibilityNames } from '~/messages/vocabulary';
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
              {item.note && <span>{item.note}</span>}
            </li>
          ))}
        </ol>
      )}
      <dl>
        <dt>{text.visibility}</dt>
        <dd>{visibilityNames[rack.visibility]}</dd>
        <dt>{text.finish}</dt>
        <dd>{finishNames[rack.finish]}</dd>
        <dt>{text.hardware}</dt>
        <dd>{rack.hardware.map((host) => hardwareNames[host.kind]).join(', ') || text.noHardware}</dd>
      </dl>
    </section>
  );
}
