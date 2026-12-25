import type { Server } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import { readConfig } from './config';
import { serve } from './http';

let server: Server;
let base = '';
let well = true;
const seen: Request[] = [];

beforeAll(async () => {
  server = serve(
    async (request) => {
      seen.push(request.clone());
      if (request.url.endsWith('/breaks')) throw new Error('Broken on purpose.');
      const headers = new Headers({ 'X-Length': String((await request.text()).length) });
      headers.append('Set-Cookie', 'a=1');
      headers.append('Set-Cookie', 'b=2');
      return new Response('answered', { status: 201, headers });
    },
    () => Promise.resolve(well),
    0,
  );
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

/** Sends exactly these bytes, which `fetch` would tidy up. */
const raw = (text: string) =>
  new Promise<string>((resolve) => {
    const socket = connect(Number(new URL(base).port), '127.0.0.1', () => socket.write(text));
    let reply = '';
    socket.on('data', (data) => (reply += data.toString()));
    socket.on('close', () => resolve(reply));
    socket.on('error', () => resolve(reply));
    setTimeout(() => socket.destroy(), 1000);
  });

describe('the service’s own server', () => {
  it('passes a request on whole, and its answer back', async () => {
    const reply = await fetch(`${base}/v1/x?q=a%20b`, {
      method: 'POST',
      body: 'hello',
      headers: { 'X-A': 'é' },
    });
    expect([reply.status, await reply.text(), reply.headers.get('X-Length')]).toEqual([201, 'answered', '5']);
    expect(reply.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
    expect(new URL(seen.at(-1)?.url ?? '').search).toBe('?q=a%20b');
  });

  it('refuses more than a megabyte, whether or not the sender says so', async () => {
    const big = new Uint8Array(1_000_001);
    expect((await fetch(base, { method: 'POST', body: big })).status).toBe(413);
    const before = seen.length;
    const chunk = `fffff\r\n${'a'.repeat(0xfffff)}\r\n`;
    const reply = await raw(`POST / HTTP/1.1\r\nHost: a\r\nTransfer-Encoding: chunked\r\n\r\n${chunk}`);
    expect(reply).toContain('413');
    expect(seen).toHaveLength(before);
  });

  it('answers what cannot be read, and carries on after a fault', async () => {
    expect(await raw('GET /[ HTTP/1.1\r\nHost: a\r\n\r\n')).toMatch(/^HTTP\/1.1 (201|400)/);
    expect(await raw('TRACE / HTTP/1.1\r\nHost: a\r\n\r\n')).toContain('400');
    await expect(fetch(`${base}/breaks`)).rejects.toThrow();
    expect((await fetch(`${base}//other.test/x`)).status).toBe(201);
    expect(new URL(seen.at(-1)?.url ?? '').host).toBe('service');
  });

  it('says whether it is well', async () => {
    expect((await fetch(`${base}/healthz`)).status).toBe(200);
    well = false;
    expect((await fetch(`${base}/healthz`)).status).toBe(503);
    well = true;
  });
});

describe('the settings', () => {
  const env = { SITE_ORIGIN: 'http://192.168.1.20:30300', PGHOST: 'db' };

  it('are read, with more than one address', () => {
    const origins = 'https://homelab.example.com/, http://192.168.1.20:30300';
    expect(readConfig({ ...env, SITE_ORIGIN: origins })).toEqual({
      port: 4000,
      origins: ['https://homelab.example.com', 'http://192.168.1.20:30300'],
      databaseUrl: '',
      mail: null,
    });
    expect(readConfig({ ...env, SMTP_URL: 'smtp://mail', MAIL_FROM: 'a@b.test' }).mail).toEqual({
      url: 'smtp://mail',
      from: 'a@b.test',
    });
  });

  it.each([
    [{}, 'SITE_ORIGIN'],
    [{ ...env, SITE_ORIGIN: '192.168.1.20:30300' }, 'must be an address such as'],
    [{ ...env, SITE_ORIGIN: 'https://homelab.example.com/app' }, 'must be an address such as'],
    [{ SITE_ORIGIN: env.SITE_ORIGIN }, 'PGPASSWORD'],
    [{ ...env, SMTP_URL: 'smtp://mail' }, 'MAIL_FROM'],
  ])('that will not do are explained: %j', (wrong, words) => {
    expect(() => readConfig(wrong)).toThrow(words);
  });
});
