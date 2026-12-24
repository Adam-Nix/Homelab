import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { Button } from './Button';
import styles from './Dialog.module.css';
import { dialogOpened } from './open-dialogs';

interface DialogProps {
  title: string;
  /** `sheet` rises from the bottom edge, within thumb reach. */
  shape?: 'centre' | 'sheet';
  onClose: () => void;
  children: ReactNode;
}

/**
 * A native modal dialog. The browser keeps focus inside it, makes the page
 * behind it inert, closes it on Escape and gives focus back afterwards.
 * Render it only while it is open.
 */
export function Dialog({ title, shape = 'centre', onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // A layout effect, because the browser only gives focus back if the dialog
  // is closed while it is still on the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const closed = dialogOpened(dialog);
    return () => {
      dialog.close();
      closed();
    };
  }, []);

  return (
    // Clicking the backdrop is a shortcut; Escape and the close button do the same job.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      className={styles.dialog}
      data-shape={shape}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.body}>
        <header className={styles.header}>
          <h2 id={titleId} tabIndex={-1}>
            {title}
          </h2>
          <Button look="plain" icon="close" iconOnly onClick={onClose}>
            Close
          </Button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
