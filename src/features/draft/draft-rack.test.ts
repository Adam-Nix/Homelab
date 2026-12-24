import { beforeEach, describe, expect, it } from 'vitest';
import { clearDraft, readDraft, saveDraft, type DraftRack } from './draft-rack';

const draft: DraftRack = {
  finish: 'beige',
  items: [
    {
      note: 'x',
      app: { id: 'a', slug: null, name: 'A', summary: '', category: 'other', cable: 'red', caution: null },
    },
  ],
};

describe('draft storage', () => {
  beforeEach(() => localStorage.clear());

  it('reads back what was saved, and forgets it when cleared', () => {
    expect(saveDraft(draft)).toBe(true);
    expect(readDraft()).toEqual(draft);
    clearDraft();
    expect(readDraft()).toBeNull();
  });

  it('drops damaged parts rather than breaking the rack', () => {
    localStorage.setItem('draft-rack', '{');
    expect(readDraft()).toBeNull();
    localStorage.setItem('draft-rack', JSON.stringify({ finish: 'gold', items: [null, { app: {} }] }));
    expect(readDraft()).toBeNull();
  });

  it.each([{ category: '__proto__' }, { category: 'zzz' }, { cable: 'toString' }])(
    'drops an app with %o, and repeats',
    (damage) => {
      const [item] = draft.items;
      if (!item) throw new Error('no item');
      const bad = { ...item, app: { ...item.app, id: 'b', ...damage } };
      localStorage.setItem('draft-rack', JSON.stringify({ ...draft, items: [item, bad, item] }));
      expect(readDraft()).toEqual(draft);
    },
  );
});
