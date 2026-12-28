import { wholeOf } from './pages';

describe('what makes a page whole', () => {
  it('knows the answers behind your own pages and a rack', () => {
    expect(wholeOf('/want-to-try')).toEqual({ handle: null, data: ['/v1/me/wants'] });
    expect(wholeOf('/my-homelab/')?.data).toEqual(['/v1/me/rack']);
    expect(wholeOf('/roundup')?.data).toContain('/v1/me/following');
    expect(wholeOf('/@mara')).toEqual({ handle: 'mara', data: ['/v1/racks/mara'] });
  });

  it('fetches nothing for other pages', () => {
    for (const path of ['/', '/explore', '/moderation', '/sign-in', '/join/CODE', '/@mara/more']) {
      expect(wholeOf(path), path).toBeNull();
    }
  });
});
