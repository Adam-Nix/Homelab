export interface Release {
  /** ISO date. */
  date: string;
  title: string;
  changes: string[];
}

/** Newest first. */
export const releases: readonly Release[] = [
  {
    date: '2026-12-27',
    title: 'A calmer look',
    changes: [
      'The site is now grey instead of yellow, in light and dark, so the racks stand out more.',
      'Pages you saved for reading offline come back after you change something.',
    ],
  },
  {
    date: '2026-12-24',
    title: 'First version',
    changes: [
      'Make a rack of the apps you run at home, and share it.',
      'Try a rack on the home page without an account.',
      'Racks can be public, readable with a private link, or private.',
      'Pictures for link previews and a badge for a README file.',
    ],
  },
];
