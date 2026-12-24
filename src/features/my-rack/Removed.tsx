import { useEffect, useRef } from 'react';
import type { StoppedItem } from '~/api/contract/racks';
import { Button } from '~/components/Button';
import { useToasts } from '~/components/Toasts';
import type { MyRackState } from '~/offline/rack-edit';
import { ReasonForm } from './ReasonForm';
import styles from './panels.module.css';
import { messages } from './messages';
import { saveWords } from './save-words';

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
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { say } = useToasts();
  // The button that was pressed has gone, so reading carries on from here, in view.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const shown = section.current;
    if (shown && 'scrollIntoView' in shown) shown.scrollIntoView({ block: 'nearest' });
  }, []);

  const skip = <Button onClick={onDone}>{text.skip}</Button>;

  return (
    <section ref={section} className={styles.stack} aria-label={text.taken(name)}>
      <h2 ref={heading} tabIndex={-1} className={styles.question}>
        {text.title(name)}
      </h2>
      {/* Undo comes first, so that it is in view whatever the size of the screen. */}
      <div className={styles.between}>
        <p>{text.taken(name)}</p>
        <Button onClick={onUndo}>{text.undo}</Button>
      </div>
      {stopped ? (
        <ReasonForm
          key={stopped.app.id}
          stopped={stopped}
          state={state}
          onSaved={(outcome) => {
            say(saveWords(outcome, messages.reason.saved));
            onDone();
          }}
        >
          {skip}
        </ReasonForm>
      ) : (
        <div className={styles.actions}>{skip}</div>
      )}
    </section>
  );
}
