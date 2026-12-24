import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/design/tokens.css', 'utf8');

type Tokens = Record<string, string>;

/** Reads one block's custom properties, resolving `light-dark()` for the given scheme. */
function tokensFrom(selector: string, scheme: 'light' | 'dark'): Tokens {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`No block for ${selector}`);
  const block = css.slice(start, css.indexOf('\n  }', start));
  const tokens: Tokens = {};
  for (const [, name = '', value = ''] of block.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    const pair = /^light-dark\((#\w+), (#\w+)\)$/.exec(value);
    tokens[name] = (scheme === 'light' ? pair?.[1] : pair?.[2]) ?? value;
  }
  return tokens;
}

function luminance(hex: string) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string) {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

const cables = ['red', 'orange', 'green', 'teal', 'blue', 'pink', 'brown', 'grey', 'white', 'lime'];

const textPairs: [string, string][] = [
  ...['--ground', '--panel', '--panel-sunk'].flatMap((ground): [string, string][] => [
    ['--ink', ground],
    ['--ink-quiet', ground],
    ['--action', ground],
  ]),
  ['--on-action', '--action'],
  ['--on-action', '--action-strong'],
  ['--danger', '--ground'],
  ['--danger', '--panel'],
  ['--good', '--ground'],
  ['--good', '--panel'],
  ['--unit-ink', '--unit-face'],
  ['--unit-ink', '--unit-lit'],
  ['--unit-quiet', '--unit-face'],
  ['--unit-quiet', '--unit-lit'],
  ['--host-ink', '--host-face'],
];

const partPairs: [string, string][] = [
  ['--edge', '--ground'],
  ['--edge', '--panel'],
  ['--edge', '--panel-sunk'],
  ['--rack-outline', '--ground'],
  ['--unit-focus', '--rack-chassis'],
  ['--unit-focus', '--unit-face'],
  ['--unit-focus', '--unit-lit'],
  ['--lamp', '--unit-face'],
];

const looks: [string, string[]][] = [
  ['the charcoal finish', []],
  ['the beige finish', ["[data-finish='beige']"]],
  ['the blueprint finish', ["[data-finish='blueprint']"]],
  ['the oxide finish', ["[data-finish='oxide']"]],
  ['high contrast', [":root[data-contrast='more']", ":root[data-contrast='more'] [data-finish]"]],
];

describe.each(['light', 'dark'] as const)('%s colours', (scheme) => {
  describe.each(looks)('with %s', (_, selectors) => {
    const tokens = Object.assign(
      {},
      tokensFrom(':root', scheme),
      ...selectors.map((s) => tokensFrom(s, scheme)),
    ) as Tokens;
    const measure = ([a, b]: [string, string]) => ratio(tokens[a] ?? '', tokens[b] ?? '');

    it.each(textPairs)('%s on %s is readable text (4.5:1)', (...pair) => {
      expect(measure(pair)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(partPairs)('%s against %s is visible (3:1)', (...pair) => {
      expect(measure(pair)).toBeGreaterThanOrEqual(3);
    });

    it.each(cables)('the %s cable tab stands out, by its colour or its edge', (cable) => {
      const best = Math.max(
        ratio(tokens[`--cable-${cable}`] ?? '', tokens['--unit-face'] ?? ''),
        tokens['--tab-edge'] === '#0000' ? 0 : ratio(tokens['--tab-edge'] ?? '', tokens['--unit-face'] ?? ''),
      );
      expect(best).toBeGreaterThanOrEqual(3);
    });
  });
});
