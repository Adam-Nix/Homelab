import { useSyncExternalStore } from 'react';

const none: readonly HTMLElement[] = [];
let open = none;
const listeners = new Set<() => void>();

function set(next: readonly HTMLElement[]) {
  open = next;
  for (const notify of listeners) notify();
}

/** Returns what to call when the dialog closes. */
export function dialogOpened(dialog: HTMLElement) {
  set([...open, dialog]);
  return () => set(open.filter((one) => one !== dialog));
}

const front = () => open.at(-1) ?? null;

/** The dialog in front at this moment, outside of rendering. */
export const topDialog = front;

/** The dialog in front, if any. Everything outside it cannot be reached. */
export function useTopDialog() {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    front,
    () => null,
  );
}
