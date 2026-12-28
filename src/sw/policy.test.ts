import { classify, isStorable, pageKey } from './policy';

const origin = 'https://rack.example';
const get = (path: string, mode = 'cors') =>
  classify({ method: 'GET', url: new URL(path, origin), mode }, origin);
const visit = (path: string) => get(path, 'navigate');

describe('what may be kept', () => {
  it.each([
    ['/v1/apps', 'catalogue'],
    ['/v1/apps/immich', 'catalogue'],
    ['/v1/session', 'session'],
    ['/v1/racks/mara', 'rack'],
    ['/v1/racks?size=small', 'data'],
    ['/v1/racks/mara/compare/rowan', 'data'],
    ['/v1/me/rack', 'data'],
  ])('keeps %s as %s', (path, kind) => expect(get(path)).toBe(kind));

  it.each([
    '/v1/moderation/reports',
    '/v1/me/export',
    '/v1/me/push-subscriptions',
    '/v1/mock/outbox?email=a@example.test',
    '/v1/auth/email-links',
    '/v1/push/key',
    '/v1/racks/mara?key=secret',
    '/v1/apps?token=abc',
    '/v1/handles/mara',
    '/manifest.webmanifest',
  ])('leaves %s alone', (path) => expect(get(path)).toBe('untouched'));

  it('never touches a change, or another site', () => {
    const url = new URL('/v1/me/rack', origin);
    expect(classify({ method: 'PATCH', url, mode: 'cors' }, origin)).toBe('untouched');
    expect(get('https://elsewhere.example/v1/me/rack')).toBe('untouched');
  });

  it('sorts pages', () => {
    expect(visit('/@mara')).toBe('rack-page');
    expect(visit('/explore')).toBe('page');
    expect(visit('/offline?from=%2Fx')).toBe('offline-page');
    const back = (to: string) => `/sign-in?next=${encodeURIComponent(to)}`;
    expect(visit(back('/@mara'))).toBe('page');
    for (const path of [
      '/auth/email?token=x',
      '/@mara?key=x',
      '/moderation',
      // The address to go back to can be a way in as well.
      back('/@mara?key=x'),
      back('/join/ABCD'),
    ]) {
      expect(visit(path)).toBe('network-page');
    }
    for (const path of ['/og/mara.png', '/badge/mara.svg', '/v1/me/export', '/healthz']) {
      expect(visit(path)).toBe('untouched');
    }
  });

  it('keeps only complete answers that allow it', () => {
    const answer = (status: number, control = 'private, no-cache') => ({
      status,
      headers: new Headers({ 'Cache-Control': control }),
    });
    expect(isStorable(answer(200))).toBe(true);
    for (const status of [0, 204, 302, 401, 404, 500]) expect(isStorable(answer(status))).toBe(false);
    expect(isStorable(answer(200, 'no-store'))).toBe(false);
  });

  it('files a page under its address without the parts that do not change it', () => {
    expect(pageKey(`${origin}/my-homelab?source=app`)).toBe(`${origin}/my-homelab`);
    expect(pageKey(`${origin}/@mara?app=immich`)).toBe(`${origin}/@mara`);
    expect(pageKey(`${origin}/explore?app=immich`)).toBe(`${origin}/explore?app=immich`);
  });
});

it('does not keep an invite address', () => {
  expect(visit('/join/SECRETCODE')).toBe('network-page');
});
