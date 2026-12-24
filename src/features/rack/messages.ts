import { appConfig } from '~/app.config';
import { apps, people, plural } from '~/messages/plural';

export const messages = {
  title: (name: string) => `${possessive(name)} rack`,
  description: (name: string, count: number, top: string[]) =>
    count === 0
      ? `${name} hasn’t added any apps yet.`
      : `${name} runs ${apps(count)} at home${top.length ? `, including ${listOf(top)}` : ''}.`,
  rackLabel: (name: string, count: number) => `${possessive(name)} rack, ${apps(count)}`,
  unit: {
    /** Read after the app's name: "Jellyfin, media, 2 of 7". */
    position: (category: string, index: number, total: number) =>
      `, ${category.toLowerCase()}, ${index} of ${total}`,
    isNew: 'New',
    hasNote: ', has a note',
  },
  lampKey: 'A lit lamp means there’s a note to read.',
  hardware: 'Hardware',
  memory: (gb: number) => `${gb} GB memory`,
  storage: (tb: number) => `${tb} TB storage`,
  details: {
    close: 'Close',
    whyLabel: 'Why it’s here',
    added: 'Added',
    credit: 'Idea from',
    appPage: (name: string) => `See who else runs ${name}`,
    custom: 'Typed in by hand, so it has no page of its own.',
    want: 'Want to try',
    wanted: 'On your list',
    yours: 'You run this too',
    wantFailed: (name: string) => `${name} wasn’t saved. Try again in a moment.`,
    wantDone: (name: string) => `${name} is on your list`,
    wantUndone: (name: string) => `${name} is off your list`,
  },
  stats: {
    apps: (count: number) => plural(count, { one: 'app', other: 'apps' }),
    followers: (count: number) => plural(count, { one: 'follower', other: 'followers' }),
    since: 'Here since',
  },
  follow: 'Follow',
  following: 'Following',
  unfollow: 'Stop following',
  followFailed: 'That didn’t go through. Try again in a moment.',
  compare: 'Compare with mine',
  edit: 'Change your rack',
  share: 'Share',
  yoursPrivate: 'Only you can see this page. Change that in your rack’s settings.',
  yoursLink: 'Only people with your private link can see this page.',
  changes: {
    title: 'Recent changes',
    added: 'Added',
    stopped: 'Stopped using',
    hardware: 'Changed the hardware',
    none: 'Nothing has changed lately.',
  },
  stopped: {
    title: 'Stopped using',
    movedTo: 'Moved to',
    none: (name: string) => `${name} hasn’t given up on anything yet.`,
  },
  /** For readers who have no account, many of whom followed a friend’s link. */
  newcomer: {
    what: `${appConfig.name} is where people show what they run on their home servers.`,
    make: 'Make your rack',
  },
  empty: {
    title: 'Nothing in the rack yet',
    visitor: (name: string) => `${name} hasn’t added any apps. Follow them to hear when they do.`,
    owner: 'Add the first app and it lands in the top slot.',
    add: 'Add an app',
  },
  sample: 'Made-up person',
  missing: {
    title: 'There’s no rack here',
    body: 'The name may be spelled differently, or its owner keeps it private.',
  },
  more: {
    label: 'More',
    mute: 'Mute',
    muted: 'Unmute',
    muteDone: (name: string) => `${name} is muted. They won’t know.`,
    unmuteDone: (name: string) => `${name} is no longer muted`,
    block: 'Block',
    unblock: 'Unblock',
    blockDone: (name: string) => `${name} is blocked and can’t see your rack`,
    unblockDone: (name: string) => `${name} is no longer blocked`,
    report: 'Report',
  },
  shareDialog: {
    title: 'Share this rack',
    link: 'Link',
    copy: 'Copy link',
    copied: 'Copied',
    copyFailed: 'Your browser didn’t allow that. Select the link and copy it yourself.',
    system: 'Share with an app',
    image: 'Download the picture',
    imageAlt: (name: string) => `A drawing of ${possessive(name)} rack`,
    badge: 'README badge',
    badgeHelp: 'Paste this into a Markdown file to show how many apps you run.',
    copyBadge: 'Copy badge code',
    privateNote: 'This rack is private, so its link, picture and badge won’t work for anyone else.',
    linkNote: 'This link has a key in it. Anyone who has it can see your rack. There’s no picture or badge.',
  },
  reportDialog: {
    title: (name: string) => `Report ${possessive(name)} rack`,
    reason: 'What’s wrong?',
    detail: 'Anything that would help us understand (optional)',
    send: 'Send report',
    done: 'Thanks. A person will look at this.',
    failed: 'The report wasn’t sent. What you wrote is still here, so try again.',
    tooMany: 'You’ve sent several reports in the last hour. Try again later.',
    reasons: {
      'private-information': 'It shows someone’s private information',
      abuse: 'It’s abusive or threatening',
      spam: 'It’s spam',
      impersonation: 'It pretends to be someone else',
      'something-else': 'Something else',
    },
  },
  people,
} as const;

export function possessive(name: string) {
  return /s$/i.test(name) ? `${name}’` : `${name}’s`;
}

function listOf(names: string[]) {
  return new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names);
}
