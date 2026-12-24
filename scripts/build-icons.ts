/**
 * Draws the mark, three rack units with cable tabs on a yellow ground, and
 * renders every icon from it. Run after changing the drawing and commit the result:
 * `node scripts/build-icons.ts`.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';

// The same colours as src/design/tokens.css, which an image file cannot read.
const colour = {
  ground: '#ffd22e',
  ink: '#17150c',
  chassis: '#24262b',
  face: '#363940',
  vent: '#17181c',
  tabs: ['#ff9f45', '#45c9c1', '#6fd07c'],
};

const svg = (size: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${body}</svg>`;

const rect = (x: number, y: number, w: number, h: number, fill: string, corner = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${corner}" fill="${fill}"/>`;

/** One faceplate: a cable tab, a lamp slot and three vents. */
function unit(y: number, tab: string) {
  const vents = [272, 312, 352].map((x) => rect(x, y + 20, 20, 40, colour.vent)).join('');
  return rect(104, y, 304, 80, colour.face, 6) + rect(116, y + 12, 44, 56, tab, 3) + vents;
}

const rack =
  rect(80, 104, 352, 304, colour.chassis, 12) + colour.tabs.map((tab, i) => unit(124 + i * 92, tab)).join('');

/** `corner` rounds the yellow square; `scale` pulls the rack inside a mask's safe circle. */
function mark({ corner = 0, scale = 1 } = {}) {
  const centred = `translate(256 256) scale(${scale}) translate(-256 -256)`;
  return svg(512, `${rect(0, 0, 512, 512, colour.ground, corner)}<g transform="${centred}">${rack}</g>`);
}

/** At tab size the faceplates blur, so this keeps only the three tabs, as the header does. */
const small = svg(
  16,
  rect(0, 0, 16, 16, colour.chassis, 3) +
    colour.tabs.map((tab, i) => rect(2, 1 + i * 5, 12, 4, tab)).join(''),
);

/** For launcher shortcuts: the same pictograms as the app's own. */
const shortcut = (path: string) =>
  svg(
    96,
    `${rect(0, 0, 96, 96, colour.ground, 16)}<path transform="translate(18 18) scale(3)" d="${path}" fill="none" stroke="${colour.ink}" stroke-width="1.75" stroke-linecap="square"/>`,
  );

/** Android draws a notification badge from the shape alone, so this has no colour or ground. */
const badge = svg(
  96,
  [16, 40, 64]
    .map((y) => `<path fill="#fff" fill-rule="evenodd" d="M10 ${y}h76v18H10zM20 ${y + 5}v8h12v-8z"/>`)
    .join(''),
);

const png = (source: string, size: number) =>
  new Resvg(source, { fitTo: { mode: 'width', value: size } }).render().asPng();

/** An .ico file is a small index followed by the pictures, which may be PNGs. */
function ico(sizes: number[], source: string) {
  const images = sizes.map((size) => png(size === 16 ? small : source, size));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((image, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(sizes[i] ?? 0, entry);
    header.writeUInt8(sizes[i] ?? 0, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
}

const out = 'public/icons';
await mkdir(out, { recursive: true });
const plain = mark({ corner: 72 });
const maskable = mark({ scale: 0.82 });

const files: Record<string, string | Buffer> = {
  'icon.svg': small,
  'icon-192.png': png(plain, 192),
  'icon-512.png': png(plain, 512),
  'maskable-192.png': png(maskable, 192),
  'maskable-512.png': png(maskable, 512),
  // iOS cuts its own corners and fills transparency with black.
  'apple-touch-icon.png': png(mark(), 180),
  'badge-96.png': png(badge, 96),
  'shortcut-rack.png': png(
    shortcut('M3 3h14v4H3zM3 8h14v4H3zM3 13h14v4H3zM5.5 5h.01M5.5 10h.01M5.5 15h.01'),
    96,
  ),
  'shortcut-add.png': png(shortcut('M10 4v12M4 10h12'), 96),
  'shortcut-explore.png': png(shortcut('M9 3a6 6 0 1 0 0 12A6 6 0 0 0 9 3zM13.5 13.5 17 17'), 96),
};

for (const [name, body] of Object.entries(files)) await writeFile(`${out}/${name}`, body);
// Browsers still ask for this address whatever the page says.
await writeFile('public/favicon.ico', ico([16, 32, 48], plain));
console.log(`Wrote ${Object.keys(files).length + 1} icons`);
