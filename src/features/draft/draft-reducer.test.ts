import { describe, expect, it } from 'vitest';
import type { AppRef } from '~/api/contract/catalogue';
import type { DraftRack } from './draft-rack';
import { draftReducer } from './draft-reducer';

const app = (id: string): AppRef => ({
  id,
  slug: id,
  name: id,
  summary: '',
  category: 'other',
  cable: 'grey',
  caution: null,
});
const rack = (...ids: string[]): DraftRack => ({
  finish: 'charcoal',
  items: ids.map((id) => ({ app: app(id), note: '' })),
});
const order = (draft: DraftRack) => draft.items.map((item) => item.app.id);

describe('draftReducer', () => {
  it('adds new apps at the top, once', () => {
    const added = draftReducer(rack('a'), { type: 'add', app: app('b') });
    expect(order(added)).toEqual(['b', 'a']);
    expect(draftReducer(added, { type: 'add', app: app('a') })).toBe(added);
  });

  it('removes an app and puts it back where it was', () => {
    const start = rack('a', 'b', 'c');
    const removed = draftReducer(start, { type: 'remove', id: 'b' });
    expect(order(removed)).toEqual(['a', 'c']);
    const [, item] = start.items;
    if (!item) throw new Error('no item');
    expect(order(draftReducer(removed, { type: 'restore', item, index: 1 }))).toEqual(['a', 'b', 'c']);
  });

  it.each([
    ['c', 'up', ['a', 'c', 'b']],
    ['a', 'down', ['b', 'a', 'c']],
    ['c', 'top', ['c', 'a', 'b']],
    ['a', 'up', ['a', 'b', 'c']],
    ['c', 'down', ['a', 'b', 'c']],
    ['missing', 'top', ['a', 'b', 'c']],
  ] as const)('moves %s %s', (id, to, expected) => {
    expect(order(draftReducer(rack('a', 'b', 'c'), { type: 'move', id, to }))).toEqual(expected);
  });

  it('changes a note and the finish', () => {
    const noted = draftReducer(rack('a'), { type: 'note', id: 'a', note: 'Films' });
    expect(noted.items[0]?.note).toBe('Films');
    expect(draftReducer(noted, { type: 'finish', finish: 'beige' }).finish).toBe('beige');
  });
});
