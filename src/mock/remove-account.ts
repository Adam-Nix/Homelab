import type { PersonRecord } from './records';
import { store } from './store';

/** Removes a person from everywhere they are mentioned. */
export function removeAccount({ handle, email }: PersonRecord): void {
  const state = store();
  state.people.delete(handle);
  state.retiredHandles.add(handle);
  // What they typed in goes too. Nobody else could point at it.
  for (const [id, owner] of state.appOwners) {
    if (owner !== handle) continue;
    state.appOwners.delete(id);
    state.apps.delete(id);
  }
  const not = (other: string) => other !== handle;
  const uncredit = (item: { creditedTo: string | null }) => {
    if (item.creditedTo === handle) item.creditedTo = null;
  };
  for (const person of state.people.values()) {
    person.followsPeople = person.followsPeople.filter(not);
    person.blocked = person.blocked.filter(not);
    person.muted = person.muted.filter(not);
    for (const want of person.wants) if (want.from === handle) want.from = null;
    person.rack.items.forEach(uncredit);
    for (const stopped of person.rack.stopped) uncredit(stopped.was.item);
    for (const one of person.notifications) one.fromHandles = one.fromHandles.filter(not);
    person.notifications = person.notifications.filter((one) => one.fromHandles.length > 0);
    // They keep what the invitation unlocked, without saying who sent it.
    if (person.invitedBy === handle) person.invitedBy = '';
  }
  state.reports = state.reports.filter((report) => report.aboutHandle !== handle);
  state.hardwareChanges.delete(handle);
  for (const [id, session] of state.sessions) if (session.handle === handle) state.sessions.delete(id);
  for (const [id, owner] of state.passkeys) if (owner === handle) state.passkeys.delete(id);
  for (const [id, one] of state.pushSubscriptions)
    if (one.handle === handle) state.pushSubscriptions.delete(id);
  for (const key of state.replies.keys()) if (key.startsWith(`${handle} `)) state.replies.delete(key);
  state.attempts.delete(`report ${handle}`);
  if (email) {
    state.outbox.delete(email);
    for (const [id, one] of state.emailTokens) if (one.email === email) state.emailTokens.delete(id);
  }
}
