import type { NotificationKind } from '~/api/contract/account';
import type { PersonRecord } from './records';

const WEEK = 7 * 86_400_000;

interface Event {
  kind: NotificationKind;
  from: string;
  appId: string | null;
  /** Milliseconds since 1970. */
  at: number;
}

/**
 * The one rule for grouping, used for what happens now and for the sample
 * history: the same kind about the same app within a week is one entry, with the
 * newest person first. Events must arrive oldest first.
 */
export function addToNotifications(
  list: PersonRecord['notifications'],
  { kind, from, appId, at }: Event,
  id: string,
) {
  const group = list.find(
    (one) => one.kind === kind && one.appId === appId && at - Date.parse(one.at) < WEEK,
  );
  if (group) {
    group.fromHandles = [from, ...group.fromHandles.filter((handle) => handle !== from)];
    group.at = new Date(at).toISOString();
    group.read = false;
    return group;
  }
  const added = { id, kind, fromHandles: [from], appId, at: new Date(at).toISOString(), read: false };
  list.push(added);
  return added;
}
