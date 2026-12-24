const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

/** Makes a person's words safe inside SVG, as text or as an attribute. */
export function escapeXml(text: string) {
  return (
    text
      // Control characters and lone surrogates are not allowed in XML at all.
      .replace(/[^\t\n\r -\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
      .replace(/[&<>"']/g, (char) => entities[char] ?? char)
  );
}

/**
 * True when the bundled fonts have every character. They are cut down to
 * Western European letters and some punctuation; a test reads the font files.
 */
export const canDraw = (text: string) =>
  /^[ -~\u00A0-\u00FF\u0152\u0153\u2013\u2014\u2018-\u201A\u201C-\u201E\u2022\u2026\u2039\u203A\u20AC\u2122\u2191\u2193\u2212]*$/.test(
    text,
  );

function widthOf(char: string) {
  if (/[ijlI.,'’:;!| ]/.test(char)) return 0.32;
  if (/[mwMW@%]/.test(char)) return 0.92;
  if (/\p{Lu}/u.test(char)) return 0.68;
  return 0.56;
}

/** A generous guess at how wide text will be, so it never runs past its space. */
export const textWidth = (text: string, size: number) =>
  Array.from(text).reduce((total, char) => total + widthOf(char), 0) * size;

/** Cuts to fit, marking the cut. */
export function clip(text: string, size: number, room: number) {
  if (textWidth(text, size) <= room) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && textWidth(`${chars.join('')}…`, size) > room) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Breaks between words, or inside one that is wider than the line. */
export function wrap(text: string, size: number, room: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (textWidth(joined, size) <= room) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && textWidth(line + char, size) > room) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}
