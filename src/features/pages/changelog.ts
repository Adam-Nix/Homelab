export interface Release {
  /** ISO date. */
  date: string;
  title: string;
  changes: string[];
}

/** Newest first. */
export const releases: readonly Release[] = [
  {
    date: '2026-12-28',
    title: 'More than one machine',
    changes: [
      'Say which apps run on which machine, and each machine gets a rack of its own.',
      'Give your machines names.',
      'Adding another machine now has a button right under your homelab.',
    ],
  },
  {
    date: '2026-12-28',
    title: 'Racks are now homelabs',
    changes: [
      'What was called a rack is now called a homelab. Old links still work.',
      'The sign-in page says what a passkey is, and what to do when no email arrives.',
      'The weekly roundup starts with the people you follow while there is little else to count.',
    ],
  },
  {
    date: '2026-12-27',
    title: 'A calmer look',
    changes: [
      'The site is now grey instead of yellow, in light and dark, so the homelabs stand out more.',
      'Pages you saved for reading offline come back after you change something.',
    ],
  },
  {
    date: '2026-12-24',
    title: 'First version',
    changes: [
      'Make a homelab of the apps you run at home, and share it.',
      'Try a homelab on the home page without an account.',
      'Homelabs can be public, readable with a private link, or private.',
      'Pictures for link previews and a badge for a README file.',
    ],
  },
];
