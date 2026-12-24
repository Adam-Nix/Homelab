import { type PointerEvent, useEffect, useState } from 'react';

interface Drag {
  from: number;
  over: number;
}

/** How close to the top or bottom edge the page starts to scroll. */
const edge = 72;

/**
 * Dragging by the handle, with a mouse, pen or finger. An extra: the move
 * buttons do the same job, so nothing here is needed from a keyboard.
 */
export function useDrag(onDrop: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    if (!drag) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrag(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [drag]);

  const handle = (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ from: index, over: index });
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!drag) return;
      if (event.clientY < edge) window.scrollBy(0, -12);
      else if (event.clientY > window.innerHeight - edge) window.scrollBy(0, 12);
      const under = document.elementFromPoint(event.clientX, event.clientY);
      const over = under?.closest<HTMLElement>('[data-index]')?.dataset.index;
      if (over !== undefined) setDrag({ from: drag.from, over: Number(over) });
    },
    onPointerUp: () => {
      if (drag && drag.over !== drag.from) onDrop(drag.from, drag.over);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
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
