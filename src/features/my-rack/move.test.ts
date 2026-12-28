import { describe, expect, it } from 'vitest';
import { readAmount } from './hardware-input';
import { focusAfter, moveTo, reorderPart } from './move';

describe('moving', () => {
  it('puts part of the order in the places that part had', () => {
    expect(reorderPart(['a', 'b', 'c', 'd'], ['d', 'b'])).toEqual(['a', 'd', 'c', 'b']);
  });

  it('moves one entry and keeps it inside the list', () => {
    expect(moveTo(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveTo(['a', 'b', 'c'], 0, 9)).toEqual(['b', 'c', 'a']);
  });

  it('keeps focus on the pressed button until it stops working', () => {
    expect(focusAfter('up', 1, 3)).toBe('up');
    expect(focusAfter('top', 0, 3)).toBe('down');
    expect(focusAfter('down', 2, 3)).toBe('up');
  });
});

describe('readAmount', () => {
  it('takes empty as not given and refuses nonsense', () => {
    expect(readAmount(' ', 10, 0, true)).toBeNull();
    expect(readAmount('2,5', 10, 0, false)).toBe(2.5);
    expect(readAmount('2.5', 10, 1, true)).toBeUndefined();
    expect(readAmount('lots', 10, 0, false)).toBeUndefined();
  });
});
