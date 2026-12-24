import { figure, isSimilar, ranked, reasonBreakdown, sizeOf, tally } from './figures';

describe('figures', () => {
  it('sends no number when too few racks back it', () => {
    expect(figure(19, 19, 20)).toEqual({ status: 'not-enough-data', minimum: 20 });
    expect(figure(3, 20, 20)).toEqual({ status: 'ok', value: 3, basis: 20 });
    expect(ranked([['a']], 19, 20)).toEqual({ status: 'not-enough-data', minimum: 20 });
  });

  it('ranks by count then key, counting a key once per rack', () => {
    expect(ranked([['b', 'b', 'a'], ['b'], ['c', 'a']], 3, 3, 2)).toEqual({
      status: 'ok',
      basis: 3,
      items: [
        { key: 'a', count: 2 },
        { key: 'b', count: 2 },
      ],
    });
    expect(tally(['x', 'y', 'y'])[0]).toEqual({ key: 'y', count: 2 });
  });

  it('counts people who gave no reason towards the basis only', () => {
    expect(reasonBreakdown(['unreliable', null, 'unreliable'], 3)).toEqual({
      status: 'ok',
      basis: 3,
      items: [{ key: 'unreliable', count: 2 }],
    });
    expect(reasonBreakdown(['unreliable'], 2).status).toBe('not-enough-data');
  });

  it('puts setups into size bands', () => {
    expect([0, 1, 5, 6, 15, 16].map(sizeOf)).toEqual([
      'small',
      'small',
      'small',
      'medium',
      'medium',
      'large',
    ]);
  });

  it('calls setups similar with two shared apps and neighbouring sizes', () => {
    const set = (count: number) => new Set(Array.from({ length: count }, (_, index) => `app${index}`));
    expect(isSimilar(set(3), set(8))).toBe(true);
    expect(isSimilar(set(3), set(1))).toBe(false);
    expect(isSimilar(set(3), set(20))).toBe(false);
    expect(isSimilar(set(8), set(20))).toBe(true);
  });
});
