import { type ReactNode, createContext, use, useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import styles from './Toasts.module.css';
import { useTopDialog } from './open-dialogs';

interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}

interface ToastApi {
  /** Says what just happened, with undo where it can be reversed. */
  say: (text: string, options?: { undo?: () => void }) => void;
}

const ToastContext = createContext<ToastApi>({ say: () => undefined });
export const useToasts = () => use(ToastContext);

/**
 * One message at a time. It stays until it is closed or replaced, so nobody
 * has to race a timer to reach the undo button.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const counter = useRef(0);
  const say = useCallback<ToastApi['say']>((text, options) => {
    counter.current += 1;
    setToast({ id: counter.current, text, undo: options?.undo });
  }, []);
  const api = useMemo(() => ({ say }), [say]);

  const dialog = useTopDialog();
  const message = toast && <Message key={toast.id} toast={toast} onClose={() => setToast(null)} />;

  return (
    <ToastContext value={api}>
      {children}
      {/* A modal dialog puts everything outside it out of reach, so messages move into it. */}
      <Region>{!dialog && message}</Region>
      {dialog && createPortal(<Region inDialog>{message}</Region>, dialog)}
    </ToastContext>
  );
}

function Region({ inDialog, children }: { inDialog?: true; children: ReactNode }) {
  return (
    <div className={styles.region} data-in-dialog={inDialog} role="status" data-print="hide">
      {children}
    </div>
  );
}

function Message({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cameFrom = useRef<Element | null>(null);

  /** The pressed button is about to go, so focus returns to where it was before. */
  const close = () => {
    const previous = cameFrom.current;
    // Everything outside an open dialog is out of reach, the main part of the page included.
    const fallback = box.current?.closest('dialog')?.querySelector('h2') ?? document.querySelector('main');
    const target = previous?.isConnected ? previous : fallback;
    if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    onClose();
  };

  return (
    // Only listens to where focus came from. The buttons inside do the work.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={box}
      className={styles.toast}
      onFocus={({ currentTarget, relatedTarget }) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget)) cameFrom.current = relatedTarget;
      }}
    >
      <p>{toast.text}</p>
      {toast.undo && (
        <Button
          look="plain"
          onClick={() => {
            toast.undo?.();
            close();
          }}
        >
          Undo
        </Button>
      )}
      <Button look="plain" icon="close" iconOnly onClick={close}>
        Close message
      </Button>
    </div>
  );
}
