import { defaultNotifications } from './build-seed';
import { notify } from './notify';
import { taken } from '~/rules/problems';
import { code, secureRandom, token } from '~/rules/random';
import { isReserved } from '~/rules/reserved';
import type { PersonRecord } from './records';
import { store } from './store';

export const handleTaken = () => taken('Someone already has that handle.');

/** Held by someone now, by an account that has since been deleted, or by nobody ever. */
export const handleInUse = (handle: string) =>
  isReserved(handle) || store().people.has(handle) || store().retiredHandles.has(handle);

/** A new account: an empty public rack, and the credit for whoever invited them. */
export function createAccount(
  signUp: { handle: string; displayName: string; inviteCode?: string | undefined },
  email: string | null,
): PersonRecord {
  const { people } = store();
  if (handleInUse(signUp.handle)) throw handleTaken();
  const now = new Date().toISOString();
  const person: PersonRecord = {
    id: `per_${token(12)}`,
    handle: signUp.handle,
    displayName: signUp.displayName,
    bio: '',
    email,
    passkeyIds: [],
    joinedAt: now,
    sample: false,
    moderator: false,
    settings: defaultNotifications(),
    rack: {
      visibility: 'public',
      hiddenByModerator: false,
      finish: 'charcoal',
      hardware: [],
      items: [],
      stopped: [],
      linkKey: token(18),
      version: 1,
      updatedAt: now,
    },
    wants: [],
    followsPeople: [],
    followsApps: [],
    blocked: [],
    muted: [],
    notifications: [],
    invite: { code: code(secureRandom, 8), joined: 0 },
    invitedBy: null,
  };
  people.set(person.handle, person);

  const wanted = signUp.inviteCode?.trim().toUpperCase();
  const inviter = wanted ? [...people.values()].find((one) => one.invite.code === wanted) : undefined;
  if (inviter && inviter !== person) {
    person.invitedBy = inviter.handle;
    inviter.invite.joined += 1;
    notify(inviter, 'invite-used', person);
  }
  return person;
}
