import type { AppRef } from '~/api/contract/catalogue';
import type { Finish } from '~/api/contract/racks';
import type { DraftRack } from './draft-rack';

type Item = DraftRack['items'][number];
export type Move = 'up' | 'down' | 'top';

export type DraftAction =
  | { type: 'add'; app: AppRef; note?: string }
  | { type: 'remove'; id: string }
  /** Puts a removed app back where it was. */
  | { type: 'restore'; item: Item; index: number }
  | { type: 'move'; id: string; to: Move }
  | { type: 'note'; id: string; note: string }
  | { type: 'finish'; finish: Finish };

const insert = (items: Item[], item: Item, index: number) => [
  ...items.slice(0, index),
  item,
  ...items.slice(index),
];

export function draftReducer(draft: DraftRack, action: DraftAction): DraftRack {
  const { items } = draft;
  const has = (id: string) => items.some((item) => item.app.id === id);
  switch (action.type) {
    case 'add':
      // New apps go in at the top.
      return has(action.app.id)
        ? draft
        : { ...draft, items: [{ app: action.app, note: action.note ?? '' }, ...items] };
    case 'remove':
      return { ...draft, items: items.filter((item) => item.app.id !== action.id) };
    case 'restore':
      return has(action.item.app.id) ? draft : { ...draft, items: insert(items, action.item, action.index) };
    case 'move': {
      const from = items.findIndex((item) => item.app.id === action.id);
      const moving = items[from];
      const last = items.length - 1;
      const to = action.to === 'top' ? 0 : Math.min(last, Math.max(0, from + (action.to === 'up' ? -1 : 1)));
      if (!moving || to === from) return draft;
      const rest = items.filter((item) => item !== moving);
      return { ...draft, items: insert(rest, moving, to) };
    }
    case 'note':
      return {
        ...draft,
        items: items.map((item) => (item.app.id === action.id ? { ...item, note: action.note } : item)),
      };
    case 'finish':
      return { ...draft, finish: action.finish };
  }
}
