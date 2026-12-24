/** Packs text files once at build time, harder than a server could on each request. */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const root = 'build/client';
const names = await readdir(root, { recursive: true });
const text = names.filter((name) => /\.(js|css|svg|json|webmanifest|txt|html)$/.test(name));

await Promise.all(
  text.map(async (name) => {
    const file = path.join(root, name);
    const body = await readFile(file);
    const [br, gz] = await Promise.all([
      promisify(brotliCompress)(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }),
      promisify(gzip)(body, { level: 9 }),
    ]);
    await Promise.all([writeFile(`${file}.br`, br), writeFile(`${file}.gz`, gz)]);
  }),
);
console.log(`Compressed ${text.length} files`);
