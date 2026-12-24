import { useEffect, useRef } from 'react';
import type { StoppedItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { useToasts } from '~/components/Toasts';
import type { MyRackState } from '~/offline/rack-edit';
import { ReasonForm } from './ReasonForm';
import styles from './panels.module.css';
import { messages } from './messages';

const text = messages.removed;

interface RemovedProps {
  /** Missing for the moment it takes the removal to be recorded. */
  stopped: StoppedItem | undefined;
  name: string;
  state: MyRackState;
  onUndo: () => void;
  onDone: () => void;
}

/** Asked after the fact, in the slot the app left. Ignoring it is fine. */
export function Removed({ stopped, name, state, onUndo, onDone }: RemovedProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { say } = useToasts();
  // The button that was pressed has gone, so reading carries on from here.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const others = (
    <>
      <Button onClick={onDone}>{text.skip}</Button>
      <Button look="plain" onClick={onUndo}>
        {text.undo}
      </Button>
    </>
  );

  return (
    <section className={styles.stack} aria-label={text.taken(name)}>
      <h2 ref={heading} tabIndex={-1} className={styles.question}>
        {text.title(name)}
      </h2>
      <p>{text.taken(name)}</p>
      {stopped ? (
        <ReasonForm
          key={stopped.app.id}
          stopped={stopped}
          state={state}
          onSaved={() => {
            say(messages.reason.saved);
            onDone();
          }}
        >
          {others}
        </ReasonForm>
      ) : (
        <div className={styles.actions}>{others}</div>
      )}
    </section>
  );
}
