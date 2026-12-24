import { request as send } from 'node:http';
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

/** Sent by hand, for what a browser would never send. */
function raw(path: string, headers: Record<string, string>, body?: { bytes: number; declare: boolean }) {
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const size = body ? { 'content-length': String(body.bytes) } : {};
    const request = send(
      new URL(path, baseURL),
      {
        method: body ? 'POST' : 'GET',
        headers: { origin: baseURL, ...(body?.declare ? size : {}), ...headers },
      },
      (response) => {
        let text = '';
        response.on('data', (chunk: Buffer) => (text += chunk.toString()));
        const done = () => resolve({ status: response.statusCode ?? 0, text });
        response.on('end', done).on('error', done);
      },
    );
    // The server may answer and close while the rest is still being written.
    request.on('error', (error) => setTimeout(() => reject(error), 2000));
    if (!body) request.end();
    else if (body.declare) request.flushHeaders();
    else {
      // Never finished: only a server that stops at its limit can answer.
      request.write(Buffer.alloc(body.bytes, 'a'));
    }
  });
}

const tooMuch = 2_000_000;
const json = { 'content-type': 'application/json' };

test('a body over the limit is refused, whether or not it says how long it is', async () => {
  for (const path of ['/v1/auth/email-links', '/share-target', '/help']) {
    expect((await raw(path, json, { bytes: tooMuch, declare: true })).status, path).toBe(413);
  }
  expect((await raw('/v1/auth/email-links', json, { bytes: tooMuch, declare: false })).status).toBe(413);
});

test('a method no page is asked with is refused, not failed', async () => {
  const status = await new Promise((resolve, reject) => {
    send(new URL('/', baseURL), { method: 'TRACE' }, (reply) => {
      reply.resume();
      resolve(reply.statusCode);
    })
      .on('error', reject)
      .end();
  });
  expect(status).toBe(405);
});

test('a request that makes no sense gets a bare 400, with nothing about the server', async () => {
  const reply = await raw('/', { host: 'a b' });
  expect(reply.status).toBe(400);
  expect(reply.text).not.toMatch(/node_modules|TypeError|\bat |[\\/]server[\\/]/);
});

test('pages and their data are personal, and depend on the cookie', async ({ request }) => {
  for (const path of ['/help', '/help.data', '/@ada.data', '/_root.data']) {
    const headers = (await request.get(path)).headers();
    expect(headers['cache-control'], path).toBe('private, no-cache');
    expect(headers.vary, path).toContain('Cookie');
  }
});
