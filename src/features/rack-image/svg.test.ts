// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Rack } from '~/api/contract/racks';
import { badgeSvg } from './badge-svg';
import { cables, finishes, ground, ink } from './palette';
import { drawName, rackSvg } from './rack-svg';
import { escapeXml, textWidth } from './svg-text';

const rackOf = (count: number, name = 'Ada', appName = 'App'): Rack => ({
  owner: { handle: 'ada', displayName: name, sample: true, bio: '', joinedAt: '2026-01-01T00:00:00Z' },
  visibility: 'public',
  finish: 'charcoal',
  hardware: [],
  items: Array.from({ length: count }, (_, index) => ({
    id: `i${index}`,
    app: {
      id: `a${index}`,
      slug: null,
      name: `${appName} ${index}`,
      summary: '',
      category: 'other',
      cable: 'blue',
      caution: null,
    },
    note: '',
    addedAt: '2026-01-01T00:00:00Z',
    creditedTo: null,
  })),
  stopped: [],
  changes: [],
  followers: 0,
  updatedAt: '2026-01-01T00:00:00Z',
  viewer: {
    isOwner: false,
    isFollowing: false,
    isMuted: false,
    isBlocked: false,
    wantedAppIds: [],
    ownAppIds: [],
  },
});

const parses = (svg: string) =>
  // A second tag soup check without a browser: no raw brackets or ampersands left in text.
  !/&(?!(?:amp|lt|gt|quot|apos);)/.test(svg) && !svg.includes('<script');

describe('rack picture', () => {
  it.each([
    [0, 'Nothing in the rack yet', '0 apps'],
    [1, 'App 0', '1 app<'],
    [120, 'and 113 more', '120 apps'],
  ])('draws %i apps', (count, expected, label) => {
    const svg = rackSvg(rackOf(count));
    expect(svg).toContain(expected);
    expect(svg).toContain(label);
  });

  it('escapes names', () => {
    const svg = rackSvg(rackOf(1, '<script>"&"</script>', '<b>&'));
    expect(parses(svg)).toBe(true);
    expect(svg).toContain('&lt;b&gt;&amp;');
    expect(escapeXml('a\u0007\uD800b')).toBe('ab');
  });

  it('keeps a 40-character name inside its space', () => {
    for (const name of ['W'.repeat(40), 'Bartholomew Featherstonehaugh-Ramirez Jr']) {
      const { size, lines } = drawName(name);
      expect(lines.length).toBeLessThanOrEqual(3);
      for (const line of lines) expect(textWidth(line, size)).toBeLessThanOrEqual(500);
    }
  });

  it('uses the handle when the fonts cannot draw the name', () => {
    expect(rackSvg(rackOf(1, 'Ада Лавлейс'))).not.toContain('Ада');
  });

  it('repeats the colours of the design tokens', () => {
    const css = readFileSync(path.resolve(import.meta.dirname, '../../design/tokens.css'), 'utf8');
    const used = JSON.stringify([ground, ink, cables, finishes]).match(/#[0-9a-f]{6}/g) ?? [];
    expect(used.length).toBeGreaterThan(30);
    for (const colour of used) expect(css).toContain(colour);
  });
});

describe('badge', () => {
  it.each([
    [0, '0 apps'],
    [1, '1 app<'],
    [120, '120 apps'],
  ])('counts %i apps', (count, label) => {
    expect(badgeSvg('Ada', count)).toContain(label);
  });

  it('is a self-contained picture with an escaped name', () => {
    const svg = badgeSvg('<a href="x">&', 9);
    expect(parses(svg)).toBe(true);
    expect(svg).toContain('<title id="t">&lt;a href=&quot;x&quot;&gt;&amp; runs 9 apps</title>');
    expect(svg).not.toMatch(/ href="|url\(|<a |<image|<script/);
  });
});
