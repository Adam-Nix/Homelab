import { safePath } from './safe-path';

describe('safePath', () => {
  it.each([
    '/my-homelab',
    '/',
    '/@mara',
    '/@mara?app=immich',
    '/explore?q=a%5Cb',
    '/settings#profile',
    '/apps/jellyfin',
  ])('keeps %s', (path) => {
    expect(safePath(path)).toBe(path);
  });

  it.each([
    '',
    '//evil.example',
    '///evil.example',
    '/\\evil.example',
    '\\/evil.example',
    '/a\\b',
    'https://evil.example',
    'http:/evil.example',
    'evil.example',
    'javascript:alert(1)',
    'data:text/html,x',
    ' /my-homelab',
    '/\t/evil.example',
    '/\n//evil.example',
    '/my-homelab\u0000',
    '/%2F%2Fevil.example',
    '/%2fevil.example',
    '/%5Cevil.example',
    '/%09/evil.example',
    '%2F%2Fevil.example',
    '/%',
    '/..//evil.example',
    '/.//evil.example',
    '/%2e%2e//evil.example',
    `/${'a'.repeat(200)}`,
  ])('refuses %j', (path) => {
    expect(safePath(path)).toBe('/my-homelab');
  });

  it('uses the fallback it is given', () => {
    expect(safePath(null, '/welcome')).toBe('/welcome');
    expect(safePath(undefined, '/')).toBe('/');
  });
});
