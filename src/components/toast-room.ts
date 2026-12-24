/** A gap above the message and the one below it, in root ems. */
const gaps = 2;

/** Stops waiting to give the room back, when another message needs it. */
let forget: (() => void) | undefined;

/**
 * Leaves room at the end of the page, and in the scroll padding, for a message
 * fixed over it. Returns what to call when the message goes. If the page is by
 * then scrolled into that room, the room stays until the person scrolls out of
 * it, because taking it away would make the page jump.
 */
export function keepRoom(message: HTMLElement) {
  // A dialog's message is at its top, and the page behind it does not scroll.
  if (message.closest('dialog')) return undefined;
  const root = document.documentElement;
  forget?.();
  const measure = () => {
    root.style.setProperty('--message-room', `calc(${message.offsetHeight}px + ${gaps}rem)`);
  };
  measure();
  root.dataset.message = '';
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
  sizes?.observe(message);

  return () => {
    sizes?.disconnect();
    const room = parseFloat(getComputedStyle(document.body).paddingBlockEnd) || 0;
    function letGo() {
      if (room > 0 && window.scrollY > 0 && window.scrollY + window.innerHeight > root.scrollHeight - room) {
        return;
      }
      forget?.();
      delete root.dataset.message;
      root.style.removeProperty('--message-room');
    }
    forget = () => {
      forget = undefined;
      window.removeEventListener('scroll', letGo);
    };
    window.addEventListener('scroll', letGo, { passive: true });
    letGo();
  };
}
