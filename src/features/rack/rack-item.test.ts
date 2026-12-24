import { faceFor, isNew, itemKey } from './rack-item';
import { messages, possessive } from './messages';

const now = Date.parse('2026-06-30T12:00:00Z');
const item = (addedAt: string, slug: string | null = 'immich') =>
  ({ id: 'itm_1', addedAt, app: { slug } }) as Parameters<typeof isNew>[0];

it('gives unsorted apps the mesh panel, so they do not pass for monitoring tools', () => {
  expect(faceFor('other')).toBe('mesh');
  expect(faceFor('monitoring')).toBe('vents');
});

it('names an item by its page, or by its ID when it has none', () => {
  expect(itemKey(item('2026-01-01T00:00:00Z'))).toBe('immich');
  expect(itemKey(item('2026-01-01T00:00:00Z', null))).toBe('itm_1');
});

it('marks only recent additions as new', () => {
  expect(isNew(item('2026-06-29T00:00:00Z'), now)).toBe(true);
  expect(isNew(item('2026-01-01T00:00:00Z'), now)).toBe(false);
});

it('writes real plurals and possessives', () => {
  expect(possessive('Jules')).toBe('Jules’');
  expect(messages.rackLabel('Ada', 1)).toBe('Ada’s rack, 1 app');
  expect(messages.description('Ada', 0, [])).toBe('Ada hasn’t added any apps yet.');
  expect(messages.description('Ada', 3, ['A', 'B', 'C'])).toBe(
    'Ada runs 3 apps at home, including A, B and C.',
  );
});
