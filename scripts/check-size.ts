/**
 * Adds up what a first visit to each main public page downloads, and fails if
 * the JavaScript is over budget. Reads the pages from a running production
 * server (`BASE`), or starts the built one itself.
 */
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const routes = [
  '/',
  '/@ada',
  '/apps/jellyfin',
  '/explore',
  '/compare/ada/mara',
  '/about',
  '/privacy',
  '/sign-in',
  '/sign-up',
];
const budget = 130 * 1024;
const root = path.resolve(import.meta.dirname, '../build/client');

function freePort() {
  return new Promise<number>((resolve) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freePort();
  const server = spawn('node', ['server/index.ts'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(port), API_MODE: 'mock', MOCK_DELAY: '0' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const base = `http://localhost:${port}`;
  for (let tries = 0; tries < 50; tries += 1) {
    const up = await fetch(`${base}/healthz`).then(
      (reply) => reply.ok,
      () => false,
    );
    if (up) return { base, stop: () => server.kill() };
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  server.kill();
  throw new Error('The server did not start. Run `npm run build` first.');
}

// Some addresses carry a trailing `#`, which is not part of the file’s name.
const read = (address: string) => readFile(path.join(root, address.replace(/[?#].*$/, '')));

async function sizes(files: Iterable<string>) {
  let gzip = 0;
  let brotli = 0;
  for (const file of files) {
    const body = await read(file);
    gzip += gzipSync(body, { level: 9 }).length;
    brotli += brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  }
  return { gzip, brotli };
}

/** The scripts the page names, and everything those import before they can run. */
async function scripts(html: string) {
  const found = new Set<string>();
  const waiting = [...html.matchAll(/["'](\/assets\/[^"']+\.js)["']/g)].map((match) => match[1] ?? '');
  while (waiting.length > 0) {
    const file = waiting.pop() ?? '';
    if (found.has(file)) continue;
    found.add(file);
    const code = (await read(file)).toString();
    // Static imports only: `import(…)` is fetched when something asks for it.
    for (const match of code.matchAll(/(?:\bfrom|\bimport)\s*["'](\.\/[^"']+\.js)["']/g)) {
      waiting.push(path.posix.join(path.posix.dirname(file), match[1] ?? ''));
    }
  }
  return found;
}

const linked = (html: string, rel: string) =>
  [...html.matchAll(/<link\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes(`rel="${rel}"`))
    .map((tag) => /href="([^"]+)"/.exec(tag)?.[1] ?? '')
    .filter(Boolean);

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

const server = process.env.BASE ? { base: process.env.BASE, stop: () => true } : await startServer();
let failed = false;
try {
  console.log(
    'Compressed size of a first visit (gzip / brotli). JavaScript budget: 130 KB in Brotli, which is what browsers get over HTTPS.\n',
  );
  for (const route of routes) {
    const reply = await fetch(`${server.base}${route}`);
    if (!reply.ok) throw new Error(`${route} answered ${reply.status}`);
    const html = await reply.text();
    const js = await sizes(await scripts(html));
    const css = await sizes(new Set(linked(html, 'stylesheet')));
    // Fonts are already compressed, so their size on disk is what travels.
    let fonts = 0;
    for (const file of linked(html, 'preload').filter((one) => one.endsWith('.woff2'))) {
      fonts += (await read(file)).length;
    }
    const over = js.brotli > budget;
    failed ||= over;
    console.log(
      `${over ? 'OVER' : 'ok  '} ${route.padEnd(20)} JS ${kb(js.gzip)} / ${kb(js.brotli)}` +
        `   CSS ${kb(css.gzip)} / ${kb(css.brotli)}   fonts ${kb(fonts)}`,
    );
  }
} finally {
  server.stop();
}
if (failed) process.exitCode = 1;
