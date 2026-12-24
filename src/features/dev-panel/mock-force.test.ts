import { forceCookie, readForced } from './mock-force';

it('writes the cookie the mock reads, and reads it back', () => {
  const written = forceCookie({ operation: 'getRack', status: 500 }).split(';')[0] ?? '';
  expect(readForced(`theme=dark; ${written}`)).toEqual({ operation: 'getRack', status: 500 });
  expect(readForced('mock_force=%7Bbroken')).toBeNull();
  expect(forceCookie(null)).toContain('Max-Age=0');
});
