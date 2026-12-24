/**
 * Bundles src/sw into build/client/sw.js and writes into it the list of files to
 * save at install. `SW_OFF=1` ships the switch-off worker instead.
 */
import { createHash } from 'node:crypto';
import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { injectManifest } from 'workbox-build';

const root = fileURLToPath(new URL('..', import.meta.url));
/** The tests point this at a copy. */
const client = process.env.CLIENT_DIR ?? path.join(root, 'build/client');
const staging = path.join(root, 'build/sw');
const off = process.env.SW_OFF === '1';

/** Names under /assets change with their contents, so they stand for the release. */
const assets = await readdir(path.join(client, 'assets'));
const version = createHash('sha256').update(assets.sort().join()).digest('hex').slice(0, 10);

await build({
  configFile: false,
  logLevel: 'warn',
  publicDir: false,
  resolve: { alias: { '~': path.join(root, 'src') } },
  define: { SW_VERSION: JSON.stringify(version), 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: off ? client : staging,
    emptyOutDir: false,
    lib: {
      entry: path.join(root, off ? 'src/sw/sw-off.ts' : 'src/sw/sw.ts'),
      formats: ['iife'],
      name: 'serviceWorker',
      fileName: () => 'sw.js',
    },
  },
});

if (off) {
  console.log('Built the switch-off service worker');
} else {
  const { count, size, warnings } = await injectManifest({
    swSrc: path.join(staging, 'sw.js'),
    swDest: path.join(client, 'sw.js'),
    globDirectory: client,
    globPatterns: ['assets/**/*.{js,css}', 'fonts/*.woff2', 'icons/*.{png,svg}'],
    dontCacheBustURLsMatching: /^assets\//,
  });
  await rm(staging, { recursive: true, force: true });
  for (const warning of warnings) console.warn(warning);
  console.log(`Service worker saves ${count} files at install, ${Math.round(size / 1024)} KB`);
}
