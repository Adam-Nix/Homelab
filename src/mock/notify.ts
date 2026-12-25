import type { Notification, NotificationKind } from '~/api/contract/account';
import { addToNotifications } from '~/rules/group-notification';
import { token } from '~/rules/random';
import type { PersonRecord } from './records';
import { store } from './store';
import { refsFor } from './views';

const unwanted = (recipient: PersonRecord, from: string) =>
  recipient.blocked.includes(from) || recipient.muted.includes(from);

/** Records that something happened to `recipient`, grouping repeats from the last week. */
export function notify(
  recipient: PersonRecord,
  kind: NotificationKind,
  from: PersonRecord,
  appId: string | null = null,
): void {
  if (recipient.handle === from.handle || unwanted(recipient, from.handle) || !recipient.settings[kind])
    return;
  addToNotifications(recipient.notifications, { kind, from: from.handle, appId, at: Date.now() }, token(12));
}

/**
 * What the person is shown: nothing from anyone they have since blocked or muted,
 * or whose rack they can no longer open. Those are left out of the count too.
 */
export function notificationsFor(person: PersonRecord): Notification[] {
  return person.notifications
    .flatMap((one) => {
      const people = refsFor(
        person,
        one.fromHandles.filter((handle) => !unwanted(person, handle)),
      );
      if (people.length === 0) return [];
      return [
        {
          id: one.id,
          kind: one.kind,
          people: people.slice(0, 3),
          othersCount: Math.max(0, people.length - 3),
          app: one.appId ? (store().apps.get(one.appId) ?? null) : null,
          at: one.at,
          read: one.read,
        },
      ];
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
