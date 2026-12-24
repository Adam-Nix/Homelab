import { readAmount } from './hardware-input';

describe('readAmount', () => {
  it('reads an empty field as not given', () => {
    expect(readAmount('  ', 10, 1, true)).toBeNull();
  });

  it('accepts a comma for the decimal point', () => {
    expect(readAmount('1,5', 10, 0, false)).toBe(1.5);
  });

  it.each(['abc', '0', '11', '2.5'])('refuses %s as a whole number from 1 to 10', (typed) => {
    expect(readAmount(typed, 10, 1, true)).toBeUndefined();
  });
});
