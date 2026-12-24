import { useCallback, useEffect, useRef } from 'react';

/**
 * For a control that is about to disappear: says where focus goes, once that
 * element is on the page.
 */
export function useFocusNext() {
  const wanted = useRef<(() => Element | null | undefined) | null>(null);
  useEffect(() => {
    const element = wanted.current?.();
    if (!(element instanceof HTMLElement)) return;
    wanted.current = null;
    element.focus();
  });
  return useCallback((find: () => Element | null | undefined) => {
    wanted.current = find;
  }, []);
}
