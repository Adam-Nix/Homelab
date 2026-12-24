import type { Notification, NotificationKind } from '~/api/contract/account';
import { DAY } from './build-seed';
import { token } from './prng';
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
  const now = Date.now();
  const group = recipient.notifications.find(
    (one) => one.kind === kind && one.appId === appId && now - Date.parse(one.at) < 7 * DAY,
  );
  if (group) {
    group.fromHandles = [from.handle, ...group.fromHandles.filter((handle) => handle !== from.handle)];
    group.at = new Date(now).toISOString();
    group.read = false;
  } else {
    recipient.notifications.push({
      id: token(12),
      kind,
      fromHandles: [from.handle],
      appId,
      at: new Date(now).toISOString(),
      read: false,
    });
  }
}

/** What the person is shown: nothing from anyone they have since blocked or muted. */
export function notificationsFor(person: PersonRecord): Notification[] {
  return person.notifications
    .flatMap((one) => {
      const people = refsFor(one.fromHandles.filter((handle) => !unwanted(person, handle)));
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
