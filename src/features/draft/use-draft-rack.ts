import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useHydrated } from '~/components/hydration';
import { type DraftRack, readDraft, saveDraft } from './draft-rack';
import { type DraftAction, draftReducer } from './draft-reducer';

/**
 * The visitor's rack. The server, and the first paint after it, show the
 * starter; a draft saved on this device takes over once the page is live.
 */
export function useDraftRack(starter: DraftRack) {
  const hydrated = useHydrated();
  const saved = useMemo(() => {
    const found = hydrated ? readDraft() : null;
    // One held for an account is not a visitor's to see.
    return found?.owner ? null : found;
  }, [hydrated]);
  const [edited, setEdited] = useState<DraftRack | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [finish, setFinish] = useState(starter.finish);
  const draft = edited ?? saved ?? { ...starter, finish };

  // Undo runs later than the render that offered it, so changes start from the newest rack.
  const latest = useRef(draft);
  useLayoutEffect(() => {
    latest.current = draft;
  });

  /**
   * With no starter to show (the catalogue did not load) and nothing stored, an
   * empty rack says nothing about what the visitor wants. Storing it would hide
   * the starter from then on.
   */
  const nothingYet = (next: DraftRack) =>
    next.items.length === 0 && starter.items.length === 0 && readDraft() === null;
  const keep = (next: DraftRack) => setBlocked(!saveDraft(next));
  return {
    draft,
    /** True when the browser refused to store it. */
    blocked,
    change: (action: DraftAction) => {
      const next = draftReducer(latest.current, action);
      latest.current = next;
      if (nothingYet(next)) {
        setFinish(next.finish);
        return;
      }
      setEdited(next);
      keep(next);
    },
    /** Stores the rack as shown, so signing up finds the starter too. */
    save: () => {
      if (!nothingYet(latest.current)) keep(latest.current);
    },
  };
}
