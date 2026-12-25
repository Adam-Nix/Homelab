import type { Settings } from '~/api/contract/account';
import { taken } from '~/rules/problems';
import { code, secureRandom, token } from '~/rules/random';
import { fold } from '~/rules/text';
import { type Db, first } from './db';
import { notify } from './notify';
import { type Person, byHandle } from './people';
import type { Change } from './router';

export const handleTaken = () => taken('Someone already has that handle.');

const defaultNotifications: Settings['notifications'] = {
  copied: true,
  followed: true,
  'invite-used': true,
  weeklyRoundupEmail: false,
  push: false,
};

/** Held by someone now, or by an account that has since been deleted. */
export async function handleInUse(db: Db, handle: string): Promise<boolean> {
  const found = await first(
    db,
    'select 1 from people where handle = $1 union all select 1 from retired_handles where handle = $1',
    [handle],
  );
  return found !== undefined;
}

export const searchText = (person: { handle: string; displayName: string; bio: string }) =>
  fold(`${person.displayName}\n${person.handle}\n${person.bio}`);

export interface SignUp {
  handle: string;
  displayName: string;
  inviteCode?: string | undefined;
}

/** A new account: an empty public rack, and the credit for whoever invited them. */
export async function createAccount(change: Change, signUp: SignUp, email: string | null): Promise<Person> {
  const { db, now } = change;
  const { handle, displayName } = signUp;
  if (await handleInUse(db, handle)) throw handleTaken();
  const wanted = signUp.inviteCode?.trim().toUpperCase();
  const inviter = wanted
    ? await first<{ id: string }>(
        db,
        'update people set invites_used = invites_used + 1 where invite_code = $1 returning id',
        [wanted],
      )
    : undefined;
  await db.rows(
    `insert into people (id, handle, display_name, search, email, notify, invite_code, was_invited,
       joined_at, visibility, finish, link_key, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'public', 'charcoal', $10, $9)`,
    [
      `per_${token(12)}`,
      handle,
      displayName,
      searchText({ handle, displayName, bio: '' }),
      email,
      defaultNotifications,
      code(secureRandom, 8),
      inviter !== undefined,
      now,
      token(18),
    ],
  );
  const person = await byHandle(db, handle);
  if (!person) throw new Error('The new account is not there.');
  if (inviter) await notify(change, inviter.id, 'invite-used', person);
  return person;
}
