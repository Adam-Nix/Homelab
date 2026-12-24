import {
  type ReactNode,
  type RefObject,
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { NavigationType, useLocation, useNavigationType } from 'react-router';
import styles from './Toasts.module.css';
import { topDialog, useTopDialog } from './open-dialogs';
import type * as Box from './ToastMessage';
import type { Memory, Toast } from './ToastMessage';

interface ToastApi {
  /** Says what just happened, with undo where it can be reversed. */
  say: (text: string, options?: { undo?: () => void }) => void;
}

interface PagedToastApi extends ToastApi {
  /** Told by `ToastPages` that the person is somewhere else now. */
  pageChanged: (how: 'back' | 'on') => void;
}

const forgotten: Memory = { next: false, origin: null, cameFrom: null, after: 0 };

const ToastContext = createContext<PagedToastApi>({
  say: () => undefined,
  pageChanged: () => undefined,
});
export const useToasts = (): ToastApi => use(ToastContext);

/** Put once inside the router: a message does not follow the person to another page. */
export function ToastPages() {
  const { pageChanged } = use(ToastContext);
  const { pathname } = useLocation();
  const how = useNavigationType();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    pageChanged(how === NavigationType.Pop ? 'back' : 'on');
  }, [pathname, how, pageChanged]);
  return null;
}

/**
 * One message at a time. It stays until it is closed or replaced, so nobody
 * has to race a timer to reach the undo button.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const counter = useRef(0);
  const memory = useRef<Memory>(forgotten);
  const shownBox = useRef<HTMLDivElement>(null);
  const done = useWatchedPerson(shownBox, memory);
  const say = useCallback<ToastApi['say']>(
    (text, options) => {
      counter.current += 1;
      memory.current = { ...forgotten, next: Boolean(options?.undo), after: done.current };
      setToast({ id: counter.current, text, undo: options?.undo });
    },
    [done],
  );
  const pageChanged = useCallback<PagedToastApi['pageChanged']>(
    (how) => {
      memory.current.next = false;
      // What the move itself raised stays: nothing else has been done since. Going back never does.
      const raisedByTheMove = how === 'on' && memory.current.after === done.current;
      if (!raisedByTheMove) setToast(null);
    },
    [done],
  );
  const api = useMemo(() => ({ say, pageChanged }), [say, pageChanged]);

  const dialog = useTopDialog();
  /*
   * A message is read out once, by the live region that could be heard when it
   * was raised. When a dialog then opens or closes, only the box moves, outside
   * any live region, so it is not read again. It is placed after the commit, so
   * that a dialog closing as the message is raised is already gone.
   */
  const [placed, setPlaced] = useState<{
    toast: Toast;
    in: HTMLElement | null;
    moved: boolean;
    box: typeof Box | undefined;
  } | null>(null);
  useEffect(() => {
    // The box comes when there is first something to put in it, so no first visit pays for it.
    // The service worker keeps every file, so this fails only if the page is older than the release.
    void import('./ToastMessage')
      .catch(() => undefined)
      .then((box) => setPlaced(toast && { toast, in: topDialog(), moved: false, box }));
  }, [toast]);
  const here = toast && placed?.toast === toast ? placed : null;
  if (here && !here.moved && here.in !== dialog) setPlaced({ ...here, moved: true });

  // Without the box the words are still said.
  const message =
    here &&
    (here.box ? (
      <here.box.Message
        key={here.toast.id}
        toast={here.toast}
        box={shownBox}
        memory={() => memory.current}
        onClose={() => setToast(null)}
      />
    ) : (
      <p className={styles.toast}>{here.toast.text}</p>
    ));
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
 * Counts what the person does, to tell one action from the next, and notices
 * when they move on from the message showing.
 *
 * Returns the count.
 */
function useWatchedPerson(box: RefObject<HTMLDivElement | null>, memory: RefObject<Memory>) {
  const done = useRef(0);
  useEffect(() => {
    const on = (event: Event) => {
      const { type, target } = event;
      const inside = target instanceof Node && box.current?.contains(target);
      if (type === 'keydown') {
        const { key, repeat } = event as KeyboardEvent;
        if (!repeat && key !== 'Tab' && key !== 'Shift') done.current += 1;
        return;
      }
      if (type === 'pointerdown' || type === 'click') done.current += 1;
      // Coming into the message, typing anywhere, or pressing outside it.
      if (type === 'input' || (type === 'focusin') === inside) memory.current.next = false;
    };
    const types = ['pointerdown', 'click', 'focusin', 'input', 'keydown'];
    for (const type of types) document.addEventListener(type, on, true);
    return () => {
      for (const type of types) document.removeEventListener(type, on, true);
    };
  }, [box, memory]);
  return done;
}
