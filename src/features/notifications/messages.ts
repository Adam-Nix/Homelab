import type { NotificationKind } from '~/api/contract/account';
import { plural } from '~/messages/plural';

export const messages = {
  title: 'Notifications',
  intro: 'Only things about you.',
  controls: 'Choose what you’re told about',
  listLabel: 'Notifications, newest first',
  unread: 'New',
  /** Follows the names: "Tomek and 2 others" + this. */
  did: {
    followed: () => 'followed you',
    copied: (app: string | null) => `copied ${app ?? 'an app'} from your homelab`,
    'invite-used': () => 'joined with your invite',
  } satisfies Record<NotificationKind, (app: string | null) => string>,
  and: 'and',
  others: (count: number) => plural(count, { one: 'other', other: 'others' }),
  also: 'With',
  andMore: (count: number) => `and ${count} more`,
  more: 'Show more',
  moreFailed: 'The older ones didn’t load. Try again in a moment.',
  emptyTitle: 'Nothing about you yet',
  emptyBody:
    'You’ll see it here when someone follows you, copies an app from your homelab or joins with your invite.',
  share: 'See your homelab',
} as const;
