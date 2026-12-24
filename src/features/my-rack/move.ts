export type Move = 'up' | 'down' | 'top';

/** The list with one entry moved to `to`, kept within its ends. */
export function moveTo<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [one] = next.splice(from, 1);
  if (one === undefined) return next;
  next.splice(Math.max(0, Math.min(to, list.length - 1)), 0, one);
  return next;
}

export const destination = (move: Move, from: number) =>
  move === 'up' ? from - 1 : move === 'down' ? from + 1 : 0;

/** Where focus belongs after a move: the pressed button, or its neighbour that still does something. */
export function focusAfter(move: Move, position: number, total: number): Move {
  if ((move === 'up' || move === 'top') && position === 0) return 'down';
  if (move === 'down' && position === total - 1) return 'up';
  return move;
}
