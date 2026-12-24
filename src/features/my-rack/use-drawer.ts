import { type RefObject, useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '~/components/hydration';

/** Which unit is open, by `appKey`, and focus following the drawer out and back. */
export function useDrawer(page: RefObject<HTMLElement | null>, detailsId: string) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const phone = useMediaQuery('(width < 48rem)');
  const previous = useRef(openKey);

  useEffect(() => {
    const before = previous.current;
    if (before === openKey) return;
    previous.current = openKey;
    // On a phone the sheet is a dialog, which handles focus itself.
    if (phone) return;
    const target = openKey
      ? page.current?.querySelector<HTMLElement>(`[id="${CSS.escape(detailsId)}"] h2`)
      : page.current?.querySelector<HTMLElement>(`[data-unit="${CSS.escape(before ?? '')}"]`);
    // Opening must not move the page: the drawer is already in view beside the rack.
    target?.focus({ preventScroll: openKey !== null });
  }, [openKey, phone, detailsId, page]);

  return {
    openKey,
    phone,
    close: () => setOpenKey(null),
    toggle: (key: string) => setOpenKey((open) => (open === key ? null : key)),
  };
}
