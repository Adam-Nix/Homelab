import { describe, expect, it } from 'vitest';
import { activeFilters, explorePath, loosest, readFilters, toSearch, without } from './filters';

const read = (search: string) => readFilters(new URLSearchParams(search));

describe('filters and the address', () => {
  it('reads every filter and writes it back', () => {
    const search = 'q=media+box&app=jellyfin&hardware=mini-pc&size=small&purpose=photos';
    expect(toSearch(read(search))).toBe(search);
  });

  it('leaves out empty fields, as a form sent without script has them', () => {
    expect(read('q=&app=&hardware=&size=medium&purpose=')).toEqual({ size: 'medium' });
  });

  it('drops what the service would refuse', () => {
    expect(read('app=No%20Such&hardware=toaster&size=huge&purpose=x&page=2')).toEqual({});
    expect(read(`q=${'a'.repeat(100)}`).q).toHaveLength(80);
  });

  it('removes one filter and keeps the rest', () => {
    const filters = read('q=dns&size=large');
    expect(explorePath(without(filters, 'q'))).toBe('/explore?size=large');
    expect(explorePath(without(without(filters, 'q'), 'size'))).toBe('/explore');
  });

  it('counts filters in use and suggests loosening typed words first', () => {
    const filters = read('purpose=media&q=dns');
    expect(activeFilters(filters)).toEqual(['q', 'purpose']);
    expect(loosest(filters)).toBe('q');
    expect(loosest({})).toBeUndefined();
  });
});
