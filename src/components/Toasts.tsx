import { type ReactNode, createContext, use, useCallback, useMemo, useRef, useState } from 'react';
import { Button } from './Button';
import styles from './Toasts.module.css';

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

  return (
    <ToastContext value={api}>
      {children}
      <div className={styles.region} role="status" data-print="hide">
        {toast && (
          <div className={styles.toast} key={toast.id}>
            <p>{toast.text}</p>
            {toast.undo && (
              <Button
                look="plain"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
              >
                Undo
              </Button>
            )}
            <Button look="plain" icon="close" iconOnly onClick={() => setToast(null)}>
              Close message
            </Button>
          </div>
        )}
      </div>
    </ToastContext>
  );
}
