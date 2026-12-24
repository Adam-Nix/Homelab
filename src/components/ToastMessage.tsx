import { type RefObject, useEffect, useLayoutEffect } from 'react';
import { Button } from './Button';
import styles from './Toasts.module.css';
import { keepRoom } from './toast-room';

export interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}

/** What is remembered about the message showing, however often its box is mounted anew. */
export interface Memory {
  /** The next Tab goes to the undo button. */
  next: boolean;
  /** Where that Tab came from, to go back to. */
  origin: HTMLElement | null;
  /** Where focus was before it came into the message. */
  cameFrom: Element | null;
  /** How many things the person had done when it was raised. */
  after: number;
}

/**
 * The message sits at the end of the page, a long way by keyboard from whatever
 * raised it. So while its undo has not been visited, the next Tab goes to it,
 * and Tab again from its last button goes back. Focus is never moved unasked:
 * typing, pressing elsewhere or changing page means the person has moved on.
 */
function tab(event: KeyboardEvent, shown: HTMLElement, held: Memory) {
  const { key, shiftKey, target: at } = event;
  if (key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  if (!(at instanceof HTMLElement)) return;
  const buttons = [...shown.querySelectorAll('button')];
  let to: HTMLElement | null | undefined = null;
  if (held.next && !shiftKey && at.closest('dialog') === shown.closest('dialog')) {
    // With focus on nothing there is nowhere to go back to.
    held.origin = at === document.body ? null : at;
    to = buttons[0];
  } else if (at === (shiftKey ? buttons[0] : buttons.at(-1))) {
    to = held.origin?.isConnected ? held.origin : null;
    held.origin = null;
  }
  if (!to) return;
  event.preventDefault();
  to.focus();
}

interface MessageProps {
  toast: Toast;
  box: RefObject<HTMLDivElement | null>;
  memory: () => Memory;
  onClose: () => void;
}

export function Message({ toast, box, memory, onClose }: MessageProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (box.current) tab(event, box.current, memory());
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  // Room is left for it, so that it does not hide what has focus.
  useLayoutEffect(() => (box.current ? keepRoom(box.current) : undefined), [box]);

  /** The pressed button is about to go, so focus returns to where it was before. */
  const close = () => {
    const previous = memory().cameFrom;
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
        if (relatedTarget && !currentTarget.contains(relatedTarget)) {
          memory().cameFrom = relatedTarget;
        }
      }}
    >
      <p>{toast.text}</p>
      {toast.undo && (
        <Button
          look="plain"
          onClick={() => {
            // In this order, so that what the undo says is not closed along with this message.
            close();
            toast.undo?.();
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
