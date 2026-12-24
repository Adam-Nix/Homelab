// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { packedFiles } from './packed-files.ts';

const root = mkdtempSync(path.join(tmpdir(), 'packed-'));
mkdirSync(path.join(root, 'assets'));
for (const file of ['assets/a.js', 'assets/a.js.br', 'assets/a.js.gz', 'assets/b.css.gz', 'logo.png.br']) {
  writeFileSync(path.join(root, file), 'x');
}
const handle = packedFiles(root);
afterAll(() => rmSync(root, { recursive: true }));

function ask(address: string, accepts: string[]) {
  const headers: Record<string, string> = {};
  const next = vi.fn();
  // Express's own request, so that its rules for choosing between encodings apply.
  const request = Object.assign(Object.create(express.request) as Request, {
    url: address,
    headers: { 'accept-encoding': accepts.join(', ') || 'identity' },
  });
  const response = { set: (values: Record<string, string>) => Object.assign(headers, values) };
  void handle(request, response as unknown as Response, next);
  expect(next).toHaveBeenCalledOnce();
  return { url: request.url, headers };
}

it('serves the Brotli file with the type of the file underneath', () => {
  // The order browsers send them in.
  expect(ask('/assets/a.js', ['gzip', 'deflate', 'br'])).toEqual({
    url: '/assets/a.js.br',
    headers: {
      'Content-Encoding': 'br',
      'Content-Type': 'text/javascript; charset=utf-8',
      Vary: 'Accept-Encoding',
    },
  });
});

it('falls back to gzip', () => {
  expect(ask('/assets/a.js', ['gzip']).url).toBe('/assets/a.js.gz');
  // Also when the browser would take Brotli, but only gzip was made.
  expect(ask('/assets/b.css', ['gzip', 'br']).url).toBe('/assets/b.css.gz');
});

it.each([
  ['the browser reads neither', '/assets/a.js', []],
  ['that packing was not made', '/assets/b.css', ['br']],
  ['the kind of file is not packed', '/logo.png', ['br']],
  ['the build never made the file', '/assets/nothing.js', ['br']],
  ['the address climbs out of the build', '/../assets/a.js', ['br']],
])('leaves the request alone when %s', (_, address, accepts) => {
  expect(ask(address, accepts)).toEqual({ url: address, headers: {} });
});

it('lists the files once, so nothing asked for is remembered or looked up later', () => {
  writeFileSync(path.join(root, 'late.js.br'), 'x');
  expect(ask('/late.js', ['br']).url).toBe('/late.js');
});
