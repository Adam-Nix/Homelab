import { type PointerEvent, useEffect, useRef, useState } from 'react';

interface Drag {
  from: number;
  over: number;
}

/** A drag in progress, kept outside React because it changes with every frame. */
interface Live extends Drag {
  row: HTMLElement;
  startY: number;
  startScroll: number;
  y: number;
  /** Height of whatever covers the bottom of the screen, such as the navigation bar. */
  covered: number;
  frame: number;
  lift?: Animation;
}

/** How close to the top or bottom edge the page starts to scroll. */
const edge = 72;
const fastest = 18;

/** Faster the further into the edge the pointer goes. */
function speed(y: number, bottom: number) {
  if (y < edge) return -Math.min(fastest, Math.ceil((edge - y) / 4));
  if (y > bottom) return Math.min(fastest, Math.ceil((y - bottom) / 4));
  return 0;
}

/**
 * Dragging by the handle, with a mouse, pen or finger. An extra: the move
 * buttons do the same job, so nothing here is needed from a keyboard.
 */
export function useDrag(onDrop: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const live = useRef<Live | null>(null);

  const stop = () => {
    const now = live.current;
    if (!now) return null;
    live.current = null;
    cancelAnimationFrame(now.frame);
    now.lift?.cancel();
    setDrag(null);
    return now;
  };

  /** Keeps the lifted row under the finger, and finds the slot the finger is over. */
  const follow = (now: Live) => {
    const travelled = now.y - now.startY + window.scrollY - now.startScroll;
    // An animation rather than a style, which the content security policy would rule out.
    if ('animate' in now.row) {
      now.lift?.cancel();
      now.lift = now.row.animate([{ translate: `0 ${travelled}px` }], { fill: 'forwards' });
    }
    for (const row of now.row.parentElement?.querySelectorAll<HTMLElement>(':scope > [data-index]') ?? []) {
      const index = Number(row.dataset.index);
      const { top, bottom } = row.getBoundingClientRect();
      // The lifted row is measured where it came from, not where it is now.
      const shift = index === now.from ? travelled : 0;
      if (now.y >= top - shift && now.y < bottom - shift && index !== now.over) {
        now.over = index;
        setDrag({ from: now.from, over: index });
        return;
      }
    }
  };

  // Keeps scrolling for as long as the pointer is held near an edge, moving or not.
  const tick = () => {
    const now = live.current;
    if (!now) return;
    const by = speed(now.y, window.innerHeight - now.covered - edge);
    if (by !== 0) {
      window.scrollBy(0, by);
      follow(now);
    }
    now.frame = requestAnimationFrame(tick);
  };

  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stop();
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  });
  useEffect(
    () => () => {
      cancelAnimationFrame(live.current?.frame ?? 0);
    },
    [],
  );

  const handle = (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const row = event.currentTarget.closest<HTMLElement>('[data-index]');
      if (event.button !== 0 || !row) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      live.current = {
        from: index,
        over: index,
        row,
        startY: event.clientY,
        startScroll: window.scrollY,
        y: event.clientY,
        covered: parseFloat(getComputedStyle(row).scrollMarginBlockEnd) || 0,
        frame: requestAnimationFrame(tick),
      };
      setDrag({ from: index, over: index });
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const now = live.current;
      if (!now) return;
      now.y = event.clientY;
      follow(now);
    },
    onPointerUp: () => {
      const done = stop();
      if (done && done.over !== done.from) onDrop(done.from, done.over);
    },
    onPointerCancel: () => void stop(),
  });

  /** Where the entry at `index` stands in the drag, for styling. */
  const state = (index: number) => {
    if (!drag) return undefined;
    if (index === drag.from) return 'lifted';
    if (index !== drag.over) return undefined;
    return drag.over < drag.from ? 'before' : 'after';
  };

  return { handle, state };
}
