// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';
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
  const request = {
    path: address,
    url: address,
    acceptsEncodings: (offered: string[]) => offered.find((one) => accepts.includes(one)) ?? false,
  } as unknown as Request;
  const response = { set: (values: Record<string, string>) => Object.assign(headers, values) };
  void handle(request, response as unknown as Response, next);
  expect(next).toHaveBeenCalledOnce();
  return { url: request.url, headers };
}

it('serves the Brotli file with the type of the file underneath', () => {
  expect(ask('/assets/a.js', ['br', 'gzip'])).toEqual({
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
  expect(ask('/assets/b.css', ['gzip']).url).toBe('/assets/b.css.gz');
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
