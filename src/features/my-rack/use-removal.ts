import { type RefObject, useEffect, useRef, useState } from 'react';
import type { RackItem } from '~/api/contract/racks';
import { useToasts } from '~/components/Toasts';
import { appKey } from '~/offline/identity';
import type { MyRackState } from '~/offline/rack-edit';
import { messages } from './messages';
import { useEdit } from './use-edit';

/**
 * Taking an app out happens at once. This keeps track of the question asked
 * afterwards, and of where focus goes once the question is closed.
 */
export function useRemoval(state: MyRackState, page: RefObject<HTMLElement | null>) {
  const { run } = useEdit(state);
  const { say } = useToasts();
  const { items, stopped } = state.rack;
  const [removed, setRemoved] = useState<{ item: RackItem; index: number } | null>(null);
  const focus = useRef<{ key: string } | { index: number } | null>(null);

  useEffect(() => {
    const wanted = focus.current;
    if (!wanted) return;
    const item =
      'key' in wanted
        ? items.find((one) => appKey(one.app) === wanted.key)
        : items[Math.min(wanted.index, items.length - 1)];
    // An app being put back is not in the list yet; wait for it.
    if (!item && 'key' in wanted) return;
    focus.current = null;
    const unit =
      item && page.current?.querySelector<HTMLElement>(`[data-unit="${CSS.escape(appKey(item.app))}"]`);
    (unit ?? page.current?.querySelector<HTMLElement>('h1'))?.focus();
  });

  const key = removed && appKey(removed.item.app);
  const gone = removed && !items.some((item) => appKey(item.app) === key);

  return {
    /** The open question, once the app has left the rack. */
    question: gone ? { ...removed, stopped: stopped.find((one) => appKey(one.app) === key) } : null,
    remove: (item: RackItem, index: number) => {
      setRemoved({ item, index });
      void run({ kind: 'remove', itemId: item.id }, messages.failed.remove(item.app.name)).then((done) => {
        if (!done) setRemoved(null);
      });
    },
    close: () => {
      if (removed) focus.current = { index: removed.index };
      setRemoved(null);
    },
    undo: (stoppedId: string) => {
      if (!removed) return;
      const { app } = removed.item;
      focus.current = { key: appKey(app) };
      setRemoved(null);
      void run({ kind: 'restore', stoppedId }, messages.failed.undo(app.name)).then(
        (done) => done && say(messages.stopped.restored(app.name)),
      );
    },
  };
}
