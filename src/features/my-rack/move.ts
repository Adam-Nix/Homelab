export type Move = 'up' | 'down' | 'top';

/** The list with one entry moved to `to`, kept within its ends. */
export function moveTo<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [one] = next.splice(from, 1);
  if (one === undefined) return next;
  next.splice(Math.max(0, Math.min(to, list.length - 1)), 0, one);
  return next;
}

/** The whole order, with the entries named in `part` in that order in the places they had. */
export function reorderPart(all: readonly string[], part: readonly string[]): string[] {
  const left = [...part];
  const moving = new Set(part);
  return all.map((id) => (moving.has(id) ? (left.shift() ?? id) : id));
}

export const destination = (move: Move, from: number) =>
  move === 'up' ? from - 1 : move === 'down' ? from + 1 : 0;

/** Where focus belongs after a move: the pressed button, or its neighbour that still does something. */
export function focusAfter(move: Move, position: number, total: number): Move {
  if ((move === 'up' || move === 'top') && position === 0) return 'down';
  if (move === 'down' && position === total - 1) return 'up';
  return move;
}
