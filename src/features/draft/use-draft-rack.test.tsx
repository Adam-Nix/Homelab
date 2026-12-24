import { renderHook } from '@testing-library/react';
import { readDraft, saveDraft } from './draft-rack';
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

describe('the visitor’s rack', () => {
  beforeEach(() => localStorage.clear());

  it('does not show a draft held for someone’s account', () => {
    saveDraft({ finish: 'charcoal', items: [{ app, note: 'Theirs' }], owner: 'ada' });
    expect(readDraft()?.owner).toBe('ada');
    const { result } = renderHook(() => useDraftRack({ finish: 'charcoal', items: [] }));
    expect(result.current.draft.items).toEqual([]);
  });
});
