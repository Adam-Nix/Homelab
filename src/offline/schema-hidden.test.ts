import { rack } from '~/features/my-rack/test-rack';
import { readRecord } from './schema';

const read = (saved: object) =>
  readRecord('ada', { server: { rack: saved, etag: '"1"' } })?.server?.rack.hidden;

describe('a saved copy of your rack', () => {
  it('opens when it was saved before racks said whether they were hidden', () => {
    expect(read(rack)).toBe(false);
  });

  it('remembers that it is hidden', () => {
    expect(read({ ...rack, hidden: true })).toBe(true);
  });
});
