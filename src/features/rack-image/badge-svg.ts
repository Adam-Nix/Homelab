import { messages } from './messages';
import { cables, finishes } from './palette';
import { escapeXml } from './svg-text';

const text = messages.badge;
const colours = finishes.charcoal;
/** Room for each character. `textLength` then holds the text to it in any font. */
const advance = 7;

/** A README badge drawn as a small rack unit: plain shapes, nothing fetched and nothing run. */
export function badgeSvg(name: string, count: number) {
  const label = text.label;
  const value = messages.count(count);
  const labelWidth = label.length * advance;
  const valueWidth = value.length * advance;
  const split = 24 + labelWidth + 8;
  const width = split + 9 + valueWidth + 20;
  const title = escapeXml(text.title(name, count));
  const screw = (x: number) => `<circle cx="${x}" cy="12" r="2" fill="${colours.hole}"/>`;
  const words = (x: number, length: number, content: string) =>
    `<text x="${x}" y="16" textLength="${length}" lengthAdjust="spacingAndGlyphs">${escapeXml(content)}</text>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="24" viewBox="0 0 ${width} 24" role="img" aria-labelledby="t d">`,
    `<title id="t">${title}</title><desc id="d">${escapeXml(text.description)}</desc>`,
    `<rect width="${width}" height="24" rx="3" fill="${colours.chassis}"/>`,
    `<rect x="1" y="1" width="${width - 2}" height="22" rx="2" fill="${colours.face}"/>`,
    `<rect x="11" y="1" width="6" height="22" fill="${cables.orange}"/>`,
    `<rect x="${split}" y="4" width="1" height="16" fill="${colours.vent}"/>`,
    screw(6),
    screw(width - 6),
    `<g fill="${colours.unitInk}" font-family="Verdana,Geneva,sans-serif" font-size="11">`,
    words(23, labelWidth, label),
    words(split + 9, valueWidth, value),
    '</g></svg>',
  ].join('');
}
