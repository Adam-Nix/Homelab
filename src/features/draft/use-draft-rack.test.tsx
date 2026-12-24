import { act, renderHook } from '@testing-library/react';
import { clearDraft, readDraft, readHeldDraft, saveDraft, saveHeldDraft } from './draft-rack';
import { useDraftRack } from './use-draft-rack';

const app = {
  id: 'app_jellyfin',
  slug: 'jellyfin',
  name: 'Jellyfin',
  summary: '',
  category: 'media',
  cable: 'blue',
  caution: null,
} as const;

const theirs = { finish: 'charcoal', items: [{ app, note: 'Theirs' }], owner: 'ada' } as const;
const rack = () => renderHook(() => useDraftRack({ finish: 'charcoal', items: [] }));

describe('the visitor’s rack', () => {
  beforeEach(() => localStorage.clear());

  it('neither shows nor writes over a draft held for someone’s account', () => {
    saveHeldDraft({ ...theirs, items: [...theirs.items] });
    const { result } = rack();
    expect(result.current.draft.items).toEqual([]);
    act(() => result.current.change({ type: 'add', app }));
    act(() => result.current.save());
    expect(readHeldDraft('ada')?.items[0]?.note).toBe('Theirs');
    expect(readDraft()?.items[0]?.note).toBe('');
  });

  it('moves one stored the old way out of harm’s reach', () => {
    localStorage.setItem('draft-rack', JSON.stringify(theirs));
    const { result } = rack();
    act(() => result.current.change({ type: 'add', app }));
    expect(readHeldDraft('ada')?.items[0]?.note).toBe('Theirs');
  });

  it('is emptied together with any held one', () => {
    saveDraft({ finish: 'charcoal', items: [] });
    saveHeldDraft({ ...theirs, items: [...theirs.items] });
    clearDraft();
    expect(localStorage).toHaveLength(0);
  });
});
