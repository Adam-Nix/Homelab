import { useEffect } from 'react';
import { messages } from './messages';

/**
 * A slow answer arrives after the page has been given its title, which is then
 * only the handle or the short name. This puts the real one in its place.
 */
export function useLateTitle(title: string) {
  useEffect(() => {
    const full = messages.pageTitle(title);
    if (document.title !== full) document.title = full;
  }, [title]);
}
