import { Handle } from '~/api/contract/primitives';
import { isHandle, suggestHandle } from './handle';

describe('suggestHandle', () => {
  it.each([
    ['Mara', 'mara'],
    ['Seán Ó Briain', 'sean-o-briain'],
    ['  Jo  &  Sam  ', 'jo-sam'],
    ["Dara O'Neill", 'dara-oneill'],
    ['小林', ''],
    ['A very long name that goes on and on forever', 'a-very-long-name-that-goes-on'],
  ])('turns %j into %j', (name, handle) => {
    expect(suggestHandle(name)).toBe(handle);
  });

  it('only suggests handles the service accepts, or too little to be one', () => {
    for (const name of ['Mara', 'x'.repeat(40), 'Home lab 2']) {
      expect(isHandle(suggestHandle(name))).toBe(true);
    }
    expect(isHandle(suggestHandle('Q'))).toBe(false);
  });

  it('agrees with the contract about what a handle is', () => {
    for (const value of ['ab', 'a-b', 'a', '-ab', 'ab-', 'Ab', 'a_b', 'x'.repeat(30), 'x'.repeat(31)]) {
      expect(isHandle(value)).toBe(Handle.safeParse(value).success);
    }
  });
});
