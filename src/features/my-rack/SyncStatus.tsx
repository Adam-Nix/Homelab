import { useState } from 'react';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { SavedCopy } from '~/components/SavedCopy';
import type { MyRackState } from '~/offline/rack-edit';
import { ConflictDialog } from './ConflictDialog';
import styles from './panels.module.css';
import { messages } from './messages';

const text = messages.sync;

/** Whether what you see has reached the service, and what to do when it can't. */
export function SyncStatus({ state }: { state: MyRackState }) {
  const { waiting, syncing, conflict, savedAt, resolveConflict } = state;
  // Closing the dialog puts the question aside; it can be opened again from the line below.
  const [aside, setAside] = useState<object | null>(null);
  return (
    <div className={styles.stack}>
      <SavedCopy savedAt={savedAt} />
      <p role="status" className={styles.status}>
        {syncing ? text.sending : waiting > 0 ? text.waiting(waiting) : ''}
      </p>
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
      {conflict && aside !== conflict && (
        <ConflictDialog conflict={conflict} onResolve={resolveConflict} onClose={() => setAside(conflict)} />
      )}
    </div>
  );
}
