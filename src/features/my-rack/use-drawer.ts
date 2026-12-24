import { type RefObject, useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '~/components/hydration';

/** Which unit is open, and focus following the drawer out and back. */
export function useDrawer(page: RefObject<HTMLElement | null>, detailsId: string) {
  const [openId, setOpenId] = useState<string | null>(null);
  const phone = useMediaQuery('(width < 48rem)');
  const previous = useRef(openId);

  useEffect(() => {
    const before = previous.current;
    if (before === openId) return;
    previous.current = openId;
    // On a phone the sheet is a dialog, which handles focus itself.
    if (phone) return;
    const target = openId
      ? page.current?.querySelector<HTMLElement>(`[id="${CSS.escape(detailsId)}"] h2`)
      : page.current?.querySelector<HTMLElement>(`[data-unit="${CSS.escape(before ?? '')}"]`);
    target?.focus({ preventScroll: openId === null });
  }, [openId, phone, detailsId, page]);

  return {
    openId,
    phone,
    close: () => setOpenId(null),
    toggle: (id: string) => setOpenId((open) => (open === id ? null : id)),
  };
}
