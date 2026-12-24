import { expect, test } from '../support/fixtures';
import { baseURL } from '../support/base-url';

/** Anyone can send forwarding headers, so the server must not believe them. */
test('a change from another site is refused even with forged forwarding headers', async ({ request }) => {
  const post = (headers: Record<string, string>) =>
    request.post('/v1/auth/email-links', { data: { email: 'nobody@example.test' }, headers });
  const forged = await post({
    origin: 'https://evil.example',
    'x-forwarded-host': 'evil.example',
    'x-forwarded-proto': 'https',
  });
  expect(forged.status()).toBe(403);
  const ours = await post({ origin: baseURL });
  expect(ours.status()).toBe(202);
});

test('pages carry the security headers, and browsers get the smaller Brotli files', async ({ request }) => {
  const page = await request.get('/@ada');
  expect(page.headers()['content-security-policy']).toContain("script-src 'self' 'nonce-");
  expect(page.headers()['x-frame-options']).toBe('DENY');
  const asset = /\/assets\/[^"']+\.js/.exec(await page.text())?.[0] ?? '';
  const file = await request.get(asset, { headers: { 'accept-encoding': 'gzip, deflate, br, zstd' } });
  expect(file.headers()['content-encoding']).toBe('br');
  expect(file.headers()['cache-control']).toContain('immutable');
});
