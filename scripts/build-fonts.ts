/**
 * Cuts Archivo down to the characters and axis ranges the design uses.
 * Run by hand after changing either; the results are committed.
 */
import { readFile, writeFile } from 'node:fs/promises';
import subsetFont from 'subset-font';

const source = 'node_modules/@fontsource-variable/archivo/files';
const axes = { wght: { min: 400, max: 850, default: 400 }, wdth: { min: 75, max: 110, default: 100 } };

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i)).join('');

const latin = `${range(0x20, 0x7e)}${range(0xa0, 0xff)}ŒœŠšŽžŸ–—‘’‚“”„†•…‰‹›€™−×→←↑↓`;
const files = [
  { name: 'latin', text: latin },
  { name: 'latin-ext', text: range(0x100, 0x17f) + range(0x1e00, 0x1eff) },
];

for (const { name, text } of files) {
  const input = await readFile(`${source}/archivo-${name}-wdth-normal.woff2`);
  const output = await subsetFont(input, text, { targetFormat: 'woff2', variationAxes: axes });
  await writeFile(`public/fonts/archivo-${name}.woff2`, output);
  console.log(`archivo-${name}.woff2`, `${(output.length / 1024).toFixed(1)} KB`);
}

// The image renderer has no variable-font support, so previews use two fixed cuts.
for (const [name, wght, wdth] of [
  ['regular', 500, 100],
  ['label', 800, 85],
] as const) {
  const input = await readFile(`${source}/archivo-latin-wdth-normal.woff2`);
  const output = await subsetFont(input, latin, {
    targetFormat: 'truetype',
    variationAxes: { wght, wdth },
  });
  await writeFile(`server/fonts/archivo-${name}.ttf`, output);
  console.log(`archivo-${name}.ttf`, `${(output.length / 1024).toFixed(1)} KB`);
}
