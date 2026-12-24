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
  const saved = useMemo(() => (hydrated ? readDraft() : null), [hydrated]);
  const [edited, setEdited] = useState<DraftRack | null>(null);
  const [blocked, setBlocked] = useState(false);
  const draft = edited ?? saved ?? starter;

  // Undo runs later than the render that offered it, so changes start from the newest rack.
  const latest = useRef(draft);
  useLayoutEffect(() => {
    latest.current = draft;
  });

  const keep = (next: DraftRack) => setBlocked(!saveDraft(next));
  return {
    draft,
    /** True when the browser refused to store it. */
    blocked,
    change: (action: DraftAction) => {
      const next = draftReducer(latest.current, action);
      latest.current = next;
      setEdited(next);
      keep(next);
    },
    /** Stores the rack as shown, so signing up finds the starter too. */
    save: () => keep(latest.current),
  };
}
