// @vitest-environment node
import { type IncomingHttpHeaders, createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import type { AddressInfo } from 'node:net';

interface Seen {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

const seen: Seen[] = [];

const service = createServer((request, response) => {
  let body = '';
  request.on('data', (chunk: Buffer) => (body += chunk.toString()));
  request.on('end', () => {
    const { method = '', url = '', headers } = request;
    seen.push({ method, url, headers, body });
    if (url.startsWith('/v1/moved')) {
      response.writeHead(302, { location: 'https://elsewhere.test/' }).end();
    } else if (url.startsWith('/v1/never')) {
      return;
    } else {
      response
        .writeHead(201, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'x-kept': 'yes' })
        .end(gzipSync('{"ok":true}'));
    }
  });
});

let origin = '';
beforeAll(async () => {
  await new Promise<void>((resolve) => service.listen(0, resolve));
  origin = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
});
afterAll(() => {
  service.closeAllConnections();
  service.close();
});
afterEach(() => {
  seen.length = 0;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function gateway(apiOrigin = origin) {
  vi.stubEnv('API_MODE', 'real');
  vi.stubEnv('API_ORIGIN', apiOrigin);
  vi.resetModules();
  return (await import('./gateway.server')).answer;
}

it('passes method, path, query, body and trusted headers on to the service', async () => {
  const answer = await gateway();
  await answer(
    new Request('http://site.test/v1/things?q=a', {
      method: 'POST',
      body: '{"a":1}',
      headers: {
        cookie: 'hl_session=x',
        'x-forwarded-for': '203.0.113.9',
        'x-forwarded-host': 'site.test',
        'accept-encoding': 'zstd',
        te: 'trailers',
      },
    }),
  );
  const [first] = seen;
  expect(first).toMatchObject({ method: 'POST', url: '/v1/things?q=a', body: '{"a":1}' });
  expect(first?.headers).toMatchObject({
    cookie: 'hl_session=x',
    'x-forwarded-for': '203.0.113.9',
    'x-forwarded-host': 'site.test',
  });
  expect(first?.headers.host).toBe(new URL(origin).host);
  expect(first?.headers['accept-encoding']).not.toBe('zstd');
  expect(first?.headers.te).toBeUndefined();
});

it('returns the reply unpacked, without the headers that described the packing', async () => {
  const response = await (await gateway())(new Request('http://site.test/v1/things'));
  expect(response.status).toBe(201);
  expect(response.headers.get('x-kept')).toBe('yes');
  expect(response.headers.has('content-encoding')).toBe(false);
  expect(response.headers.has('content-length')).toBe(false);
  expect(await response.json()).toEqual({ ok: true });
});

it('leaves redirects for the browser to decide about', async () => {
  const response = await (await gateway())(new Request('http://site.test/v1/moved'));
  expect(response.status).toBe(302);
  expect(seen).toHaveLength(1);
});

async function expectUnavailable(response: Response) {
  expect(response.status).toBe(503);
  expect(response.headers.get('content-type')).toBe('application/problem+json');
  expect(await response.json()).toMatchObject({ type: '/problems/unavailable', status: 503 });
}

it('answers in the contract’s format when the service is down', async () => {
  const answer = await gateway('http://127.0.0.1:1');
  await expectUnavailable(await answer(new Request('http://site.test/v1/things')));
});

it('gives up after 15 seconds at most', async () => {
  const soon = AbortSignal.timeout(20);
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(soon);
  const answer = await gateway();
  await expectUnavailable(await answer(new Request('http://site.test/v1/never')));
  expect(timeout).toHaveBeenCalledWith(15_000);
});

it('refuses to start in real mode without the service’s address', async () => {
  await expect(gateway('')).rejects.toThrow('API_ORIGIN');
});

/** A body of this many bytes that never says how long it is. */
function endless(bytes: number) {
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= bytes) {
        controller.close();
        return;
      }
      sent += 64_000;
      controller.enqueue(new Uint8Array(64_000));
    },
  });
  return { body, sent: () => sent };
}

it.each(['mock', 'real'])('stops reading a body over the limit and answers 413 (%s)', async (mode) => {
  const answer = await gateway();
  vi.stubEnv('API_MODE', mode);
  vi.resetModules();
  const { answer: fresh } = await import('./gateway.server');
  const huge = endless(50_000_000);
  const request = new Request('http://app.test/v1/auth/email-links', {
    method: 'POST',
    body: huge.body,
    duplex: 'half',
  } as RequestInit);
  const reply = await (mode === 'mock' ? fresh : answer)(request);
  expect(reply.status).toBe(413);
  expect(huge.sent()).toBeLessThan(1_500_000);
  expect(seen).toEqual([]);
});
