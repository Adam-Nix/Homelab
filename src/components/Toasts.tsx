import {
  type ReactNode,
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import styles from './Toasts.module.css';
import { topDialog, useTopDialog } from './open-dialogs';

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
  /*
   * A message is read out once, by the live region that could be heard when it
   * was raised. When a dialog then opens or closes, only the box moves, outside
   * any live region, so it is not read again. It is placed after the commit, so
   * that a dialog closing as the message is raised is already gone.
   */
  const [placed, setPlaced] = useState<{ toast: Toast; in: HTMLElement | null; moved: boolean } | null>(null);
  useEffect(() => {
    queueMicrotask(() => setPlaced(toast && { toast, in: topDialog(), moved: false }));
  }, [toast]);
  const here = toast && placed?.toast === toast ? placed : null;
  if (here && !here.moved && here.in !== dialog) setPlaced({ ...here, moved: true });

  const message = here && <Message key={here.toast.id} toast={here.toast} onClose={() => setToast(null)} />;
  const region = (where: HTMLElement | null) => {
    const shown = where === dialog && message;
    const heard = here !== null && !here.moved && here.in === where;
    return (
      <div className={styles.region} data-in-dialog={where ? true : undefined} data-print="hide">
        <div role="status">{heard && shown}</div>
        {/* Moved here it is not announced, so it is a landmark for those looking for it. */}
        {!heard && shown && <section aria-label="Message">{shown}</section>}
      </div>
    );
  };

  return (
    <ToastContext value={api}>
      {children}
      {region(null)}
      {/* A modal dialog puts everything outside it out of reach, so messages move into it. */}
      {dialog && createPortal(region(dialog), dialog)}
    </ToastContext>
  );
}

/**
 * The message sits at the end of the page, a long way by keyboard from whatever
 * raised it. So while its undo has not been visited, the next Tab goes to it,
 * and Tab again from its last button goes back. Focus is never moved unasked,
 * and typing something means the person has moved on.
 */
function useNextInTabOrder(box: RefObject<HTMLElement | null>, offered: boolean) {
  useEffect(() => {
    if (!offered) return;
    let waiting = true;
    let origin: HTMLElement | null = null;
    const onFocus = () => {
      if (box.current?.contains(document.activeElement)) waiting = false;
    };
    const onInput = () => {
      waiting = false;
    };
    const onKey = (event: KeyboardEvent) => {
      const at = event.target;
      const shown = box.current;
      if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
      if (!shown || !(at instanceof HTMLElement)) return;
      const buttons = [...shown.querySelectorAll('button')];
      let to: HTMLElement | null | undefined = null;
      if (waiting && !event.shiftKey && at.closest('dialog') === shown.closest('dialog')) {
        origin = at;
        to = buttons[0];
      } else if (at === (event.shiftKey ? buttons[0] : buttons.at(-1))) {
        to = origin?.isConnected ? origin : null;
        origin = null;
      }
      if (!to) return;
      event.preventDefault();
      to.focus();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('input', onInput, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('input', onInput, true);
    };
  }, [box, offered]);
}

function Message({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cameFrom = useRef<Element | null>(null);
  useNextInTabOrder(box, Boolean(toast.undo));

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
