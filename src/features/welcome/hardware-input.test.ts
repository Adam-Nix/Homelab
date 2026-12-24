import { optionalNumber } from './hardware-input';

describe('optionalNumber', () => {
  it('reads an empty field as not given', () => {
    expect(optionalNumber('  ', 1, 10, true)).toBeNull();
  });

  it('accepts a comma for the decimal point', () => {
    expect(optionalNumber('1,5', 0, 10, false)).toBe(1.5);
  });

  it.each(['abc', '0', '11', '2.5'])('refuses %s as a whole number from 1 to 10', (typed) => {
    expect(optionalNumber(typed, 1, 10, true)).toBeUndefined();
  });
});
