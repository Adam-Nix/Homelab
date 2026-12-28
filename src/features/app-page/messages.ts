import type { AppPage } from '~/api/contract/catalogue';
import { people, plural, racks } from '~/messages/plural';

export const messages = {
  runs: (count: number) => (count === 1 ? 'public homelab runs this.' : 'public homelabs run this.'),
  describe: (summary: string, count: number | null) =>
    count === null
      ? `${summary}. See what people who run it say about it.`
      : `${summary}. ${plural(count, { one: 'homelab runs it', other: 'homelabs run it' })}.`,
  official: 'Official project',
  findRacks: 'Look for homelabs that run it',
  inRack: 'In your homelab',
  follow: 'Follow this app',
  unfollow: 'Stop following',
  followed: (name: string) => `You’re following ${name}`,
  unfollowed: (name: string) => `You’re no longer following ${name}`,
  followFailed: 'That didn’t go through. Try again in a moment.',
  caution: {
    'password-manager':
      'This one holds passwords. Some people prefer not to say publicly that they run it, so think about that before adding it to a public homelab.',
    'remote-access':
      'This one is a way into your network. Some people prefer not to say publicly that they run it, so think about that before adding it to a public homelab.',
  },
  figures: {
    title: 'What homelabs show',
    none: 'There isn’t enough data yet.',
    why: (minimum: number) =>
      `Numbers appear once at least ${racks(minimum)} back them, so one or two people can’t look like a trend.`,
    withheld: (names: string, minimum: number) =>
      `Not enough data yet for ${names}. Each needs at least ${racks(minimum)} behind it.`,
    names: {
      racks: 'how many homelabs run it',
      oftenWith: 'what it’s run with',
      movedFrom: 'what people moved from',
      movedTo: 'what people moved to',
      stopReasons: 'why people stop',
    } satisfies Partial<Record<keyof AppPage, string>>,
    racksTitle: 'Homelabs running it',
    block: (size: number) => (size === 1 ? 'Each block is one homelab.' : `Each block is ${racks(size)}.`),
    personBlock: (size: number) =>
      size === 1 ? 'Each block is one person.' : `Each block is ${people(size)}.`,
    oftenWith: 'Often run with',
    ofRacks: (count: number, basis: number) =>
      `${count} of ${plural(basis, { one: 'homelab', other: 'homelabs' })}`,
    ofPeople: (count: number, basis: number) => `${count} of ${people(basis)}`,
    moves: 'Moves',
    movedFrom: 'Moved here from',
    movedTo: 'Moved on to',
    moveCount: racks,
    moveBasis: {
      from: (basis: number) => `Out of ${racks(basis)} that moved here.`,
      to: (basis: number) => `Out of ${racks(basis)} that moved on.`,
    },
    stopReasons: 'Why people stop',
    nothing: 'Nothing recorded.',
  },
  notes: {
    title: 'In people’s own words',
    one: 'Each note is one person speaking, not a trend.',
    keep: 'Why some keep it',
    stop: 'Why some stopped',
    none: 'Nobody has written a note about it yet.',
    nobodyKeeps: 'Nobody who keeps it has written why.',
    nobodyStopped: 'Nobody who stopped has written why.',
  },
  similar: 'Similar apps',
  missing: {
    title: 'There’s no app here',
    body: 'The name may be spelled differently, or it isn’t in the catalogue yet.',
  },
} as const;
