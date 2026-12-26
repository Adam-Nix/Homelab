/** Product-wide settings. The working name lives here and nowhere else. */
export const appConfig = {
  name: 'Homelab',
  shortName: 'Homelab',
  tagline: 'See what people run at home, and what they gave up on.',
  description:
    'Show what you run at home, see what people with a setup like yours run, and find out what they gave up on.',
  sourceUrl: 'https://github.com/Adam-Nix/homelab',
  themeColour: { light: '#d3d8de', dark: '#14171b' },
  /** A figure backed by fewer racks than this is never shown. */
  minimumRacksForFigures: 20,
  /** How long an app keeps its "New" mark. */
  newMarkDays: 14,
  /** Bounds for pasted compose files, checked before parsing. */
  compose: { maxBytes: 256 * 1024, maxServices: 200 },
  /** How many recently visited racks stay readable offline. */
  offlineRacks: 20,
} as const;
