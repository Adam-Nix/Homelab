import { people, racks } from '~/messages/plural';

const list = (names: string[]) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names);

export const messages = {
  title: 'Weekly roundup',
  covers: 'The week from',
  to: 'to',
  similar: {
    title: 'Setups like yours',
    /** Read after the large number. */
    count: (count: number) => (count === 1 ? 'setup is like yours' : 'setups are like yours'),
    how: 'They run at least two of your apps and are about the same size.',
  },
  added: {
    title: 'What they added',
    /** Read before the app's name. */
    lead: (count: number, basis: number) => `${count} of ${basis} setups like yours added `,
    also: 'Also added',
    none: 'Nobody in those setups added an app this week.',
  },
  leaving: {
    title: 'What they’re leaving',
    lead: (count: number, basis: number) => `${count} of ${basis} setups like yours stopped using `,
    also: 'Also dropped',
    none: 'Nobody in those setups stopped using an app this week.',
  },
  outOf: (count: number, basis: number) => `${count} of ${basis}`,
  youRun: 'You run this',
  followed: {
    title: 'Apps you follow',
    /** `count` racks took the app in this week; `basis` run it now. */
    line: (count: number, basis: number) =>
      count === 0
        ? `: no new racks this week. ${racks(basis)} ${basis === 1 ? 'runs' : 'run'} it.`
        : `: ${racks(count)} added it this week. ${racks(basis)} ${basis === 1 ? 'runs' : 'run'} it.`,
  },
  short: {
    title: 'Not enough to count yet',
    rule: (minimum: number) => `We only show a figure when at least ${minimum} racks are behind it.`,
    similar: 'So far there aren’t that many setups like yours.',
    apps: (names: string[]) => `Too few racks run ${list(names)}.`,
    emptyRack: 'Your rack is empty. Setups count as similar when they share at least two apps with yours.',
    fewApps: 'Setups count as similar when they share at least two apps with yours, so adding more can help.',
    add: 'Add apps',
  },
  people: {
    title: 'People you follow',
    quiet: (names: string[]) =>
      names.length <= 3
        ? `Nothing new from ${list(names)}.`
        : `Nothing new from ${people(names.length)} you follow.`,
    allMuted: 'You’ve muted everyone you follow.',
    noneTitle: 'You don’t follow anyone yet',
    none: 'Follow someone with a setup you like and their changes turn up here each week.',
    find: 'Find someone to follow',
  },
  end: 'That’s all for this week. The next roundup is due on',
} as const;
