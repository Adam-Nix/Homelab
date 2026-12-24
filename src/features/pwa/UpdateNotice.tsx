import { useState } from 'react';
import { Button } from '~/components/Button';
import styles from './Notices.module.css';
import { messages } from './messages';
import { applyUpdate, useUpdateReady } from './registration';
import { hasUnsavedTyping } from './typing';

/** Offers the new version. Nothing reloads until a button here is pressed. */
export function UpdateNotice() {
  const ready = useUpdateReady();
  const [later, setLater] = useState(false);
  const [warned, setWarned] = useState(false);
  const text = messages.update;
  const showing = ready && !later;

  const reload = () => {
    if (hasUnsavedTyping() && !warned) setWarned(true);
    else void applyUpdate();
  };

  return (
    // The region is always there, so that filling it is announced.
    <div role="status" className={styles.region} data-print="hide">
      {showing && (
        <div className={styles.update}>
          <p>{warned ? text.unsaved : text.ready}</p>
          <Button look={warned ? 'danger' : 'main'} onClick={reload}>
            {warned ? text.reloadAnyway : text.reload}
          </Button>
          <Button
            onClick={() => {
              setLater(true);
              document.querySelector('main')?.focus({ preventScroll: true });
            }}
          >
            {text.later}
          </Button>
        </div>
      )}
    </div>
  );
}
