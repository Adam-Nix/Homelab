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
    expect(readDraft()).toEqual({ finish: 'charcoal', items: [] });
  });
});
