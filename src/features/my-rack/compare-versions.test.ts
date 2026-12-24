import { describe, expect, it } from 'vitest';
import type { StoppedItem } from '~/api/contract/racks';
import { compare, type Compared } from './compare-versions';
import { item, rack } from './test-rack';

const holding = (...names: string[]): Compared => ({ ...rack, items: names.map(item) });

const stopped = (name: string, change: Partial<StoppedItem> = {}): StoppedItem => ({
  id: `stp_${name}`,
  app: item(name).app,
  reason: null,
  note: '',
  movedTo: null,
  stoppedAt: '2026-01-01T00:00:00Z',
  ...change,
});

const forty = Array.from({ length: 40 }, (_, at) => `App ${at + 1}`);

const nothing = (found: ReturnType<typeof compare>) =>
  Object.values(found).every((value) => (Array.isArray(value) ? value.length === 0 : !value));

describe('compare', () => {
  it('finds nothing between two copies, whatever their entry ids', () => {
    const renumbered = { ...rack, items: rack.items.map((one) => ({ ...one, id: `${one.id}_2` })) };
    expect(nothing(compare(rack, renumbered))).toBe(true);
  });

  it('names what only one side has, without calling the rest moved', () => {
    const found = compare(holding('New', 'A', 'B', 'C'), holding('A', 'C', 'Other'));
    expect(found.onlyMine).toEqual(['New', 'B']);
    expect(found.onlyTheirs).toEqual(['Other']);
    expect(found.moved).toEqual([]);
  });

  it('names the one app that moved, not every line it shifted', () => {
    expect(compare(holding(...forty), holding(...forty.slice(1), 'App 1')).moved).toEqual(['App 1']);
    expect(compare(holding('A', 'B'), holding('B', 'A')).moved).toHaveLength(1);
  });

  it('names the fewest apps in a long rack with several moves', () => {
    const shuffled = ['App 40', ...forty.slice(0, 9), ...forty.slice(10, 39), 'App 10'];
    const found = compare(holding(...forty), holding(...shuffled));
    expect(found.moved).toEqual(['App 10', 'App 40']);
    expect(nothing({ ...found, moved: [] })).toBe(true);
  });

  it('tells a changed note from a move, and reports both', () => {
    const theirs = holding('B', 'C', 'A');
    theirs.items = theirs.items.map((one) => (one.app.name === 'B' ? { ...one, note: 'On the NAS' } : one));
    const found = compare(holding('A', 'B', 'C'), theirs);
    expect(found.notes).toEqual(['B']);
    expect(found.moved).toEqual(['A']);
  });

  it('matches someone’s own app by name and notices a new description', () => {
    const own = (id: string, summary: string) => {
      const one = item('Mine');
      return { ...one, app: { ...one.app, id, slug: null, summary } };
    };
    const found = compare({ ...rack, items: [own('a', 'Old')] }, { ...rack, items: [own('b', 'New')] });
    expect(found.onlyMine).toEqual([]);
    expect(found.descriptions).toEqual(['Mine']);
  });

  it('compares stopped apps by app', () => {
    const found = compare(
      { ...rack, stopped: [stopped('Plex'), stopped('Emby')] },
      {
        ...rack,
        stopped: [
          stopped('Emby', { reason: 'too-heavy', note: 'Slow', movedTo: item('Alpha').app }),
          stopped('Kodi'),
        ],
      },
    );
    expect(found.stoppedOnlyMine).toEqual(['Plex']);
    expect(found.stoppedOnlyTheirs).toEqual(['Kodi']);
    expect(found.stoppedReasons).toEqual(['Emby']);
    expect(found.stoppedNotes).toEqual(['Emby']);
    expect(found.stoppedMovedTo).toEqual(['Emby']);
  });

  it('compares visibility, finish and machines, counting equal machines', () => {
    const pi = { id: '1', kind: 'raspberry-pi', system: 'debian', memoryGb: 8, storageTb: null } as const;
    const found = compare(
      { ...rack, hardware: [pi, { ...pi, id: '2' }] },
      { ...rack, visibility: 'private', finish: 'beige', hardware: [{ ...pi, id: '3' }] },
    );
    expect(found.visibility).toBe(true);
    expect(found.finish).toBe(true);
    expect(found.hardwareOnlyMine).toHaveLength(1);
    expect(found.hardwareOnlyTheirs).toEqual([]);
  });
});
