import type { Rack } from '~/api/contract/racks';
import { categoryNames, hardwareNames, systemNames } from '~/messages/vocabulary';
import { messages } from './messages';
import { cables, finishes, ground, ink, type Hardware } from './palette';
import { canDraw, clip, escapeXml, textWidth, wrap } from './svg-text';

export const imageSize = { width: 1200, height: 630 } as const;

const shown = 7;
const nameRoom = 500;
const rack = { x: 620, y: 40, width: 540, height: 550 } as const;
const unit = { x: rack.x + 44, width: rack.width - 88, height: 52, step: 57 } as const;

interface Type {
  size: number;
  fill: string;
  label?: boolean;
}

function words(x: number, y: number, text: string, { size, fill, label = false }: Type) {
  // Both font files share a family name, so weight and width choose between them.
  const face = label ? 'font-weight="800" font-stretch="semi-condensed"' : 'font-weight="500"';
  return `<text x="${x}" y="${y}" font-family="Archivo SemiBold" ${face} font-size="${size}" fill="${fill}">${escapeXml(text)}</text>`;
}

const box = (x: number, y: number, width: number, height: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="4" fill="${fill}" ${extra}/>`;

function appUnit(item: Rack['items'][number], y: number, colours: Hardware) {
  const { app } = item;
  const vents = Array.from({ length: 8 }, (_, index) =>
    box(unit.x + unit.width - 100 + index * 10, y + 14, 4, 24, colours.vent),
  ).join('');
  const name = canDraw(app.name) ? app.name : categoryNames[app.category];
  return [
    box(unit.x, y, unit.width, unit.height, colours.face),
    box(unit.x, y, 14, unit.height, cables[app.cable], `stroke="${colours.tabEdge}"`),
    words(unit.x + 34, y + 36, clip(name, 27, unit.width - 160), {
      size: 27,
      fill: colours.unitInk,
      label: true,
    }),
    vents,
  ].join('');
}

/** A blank faceplate with its two screws, filling an unused slot. */
function blank(y: number, colours: Hardware) {
  const screw = (x: number) => `<circle cx="${x}" cy="${y + 26}" r="4" fill="${colours.hole}"/>`;
  return `<g opacity="0.55">${box(unit.x, y, unit.width, unit.height, colours.face)}${screw(unit.x + 16)}${screw(unit.x + unit.width - 16)}</g>`;
}

function drawRack({ items, finish, hardware }: Rack) {
  const colours = finishes[finish];
  const top = rack.y + 20;
  const parts = [box(rack.x, rack.y, rack.width, rack.height, colours.chassis)];
  for (let y = top; y < rack.y + rack.height - 24; y += 19) {
    parts.push(
      box(rack.x + 16, y, 11, 11, colours.hole),
      box(rack.x + rack.width - 27, y, 11, 11, colours.hole),
    );
  }
  for (let slot = 0; slot < shown; slot += 1) {
    const item = items[slot];
    const y = top + slot * unit.step;
    parts.push(item ? appUnit(item, y, colours) : blank(y, colours));
  }
  if (items.length === 0) {
    parts.push(words(unit.x + 34, top + 36, messages.empty, { size: 26, fill: colours.unitInk }));
  }
  const below = top + shown * unit.step;
  if (items.length > shown) {
    const more = messages.more(items.length - shown);
    parts.push(words(unit.x + 34, below + 26, more, { size: 26, fill: colours.quiet, label: true }));
  }
  const [host] = hardware;
  if (host) {
    const y = rack.y + rack.height - 74;
    parts.push(
      box(unit.x, y, unit.width, 58, colours.host),
      words(unit.x + 20, y + 38, `${systemNames[host.system]}, ${hardwareNames[host.kind]}`, {
        size: 25,
        fill: colours.hostInk,
        label: true,
      }),
    );
  }
  return parts.join('');
}

/** The name as large as it can be in at most three lines. */
export function drawName(name: string) {
  const size = [96, 76, 62].find((one) => wrap(name, one, nameRoom).length <= 2) ?? 48;
  const lines = wrap(name, size, nameRoom);
  if (lines.length > 3) lines.splice(2, lines.length, clip(lines.slice(2).join(''), size, nameRoom));
  return { size, lines };
}

/** The link preview: who it is at the left, their rack at the right. */
export function rackSvg(data: Rack) {
  const { owner, items } = data;
  const name = canDraw(owner.displayName) ? owner.displayName : `@${owner.handle}`;
  const { size, lines } = drawName(name);
  const first = 300 - ((lines.length - 1) * size) / 2;
  const count = messages.count(items.length);
  const tabs = ['orange', 'teal', 'green'] as const;
  const brandWidth = Math.round(textWidth(messages.brand, 32)) + 96;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${imageSize.width}" height="${imageSize.height}" viewBox="0 0 ${imageSize.width} ${imageSize.height}">`,
    `<rect width="100%" height="100%" fill="${ground}"/>`,
    box(64, 56, brandWidth, 58, finishes.charcoal.face),
    ...tabs.map((cable, index) => box(80, 70 + index * 12, 28, 7, cables[cable])),
    words(124, 96, messages.brand, { size: 32, fill: finishes.charcoal.unitInk, label: true }),
    ...lines.map((line, index) => words(64, first + index * size, line, { size, fill: ink, label: true })),
    words(64, first + (lines.length - 1) * size + 76, count, { size: 40, fill: ink }),
    words(64, 570, clip(`@${owner.handle}`, 30, nameRoom), { size: 30, fill: ink }),
    drawRack(data),
    '</svg>',
  ].join('');
}
