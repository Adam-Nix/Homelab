import type { Settings } from '~/api/contract/account';
import type { Finish, Hardware, PersonRef, Visibility } from '~/api/contract/racks';
import { notFound } from '~/rules/problems';
import { type Db, first } from './db';

/** A person with their rack's own settings, as one row holds them. */
export interface Person {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  email: string | null;
  moderator: boolean;
  sample: boolean;
  notify: Settings['notifications'];
  inviteCode: string;
  invitesUsed: number;
  wasInvited: boolean;
  joinedAt: Date;
  visibility: Visibility;
  finish: Finish;
  hardware: Hardware[];
  linkKey: string;
  version: number;
  hidden: boolean;
  updatedAt: Date;
}

/** The columns of a `Person`, from a `people` called `p`. */
export const personColumns = `p.id, p.handle, p.display_name as "displayName", p.bio, p.email, p.moderator,
  p.sample, p.notify, p.invite_code as "inviteCode", p.invites_used as "invitesUsed",
  p.was_invited as "wasInvited", p.joined_at as "joinedAt", p.visibility, p.finish, p.hardware,
  p.link_key as "linkKey", p.version, p.hidden_at is not null as hidden, p.updated_at as "updatedAt"`;

export const etagOf = (person: Person) => `"v${person.version}"`;

export const personRef = ({ handle, displayName, sample }: Person): PersonRef => ({
  handle,
  displayName,
  sample,
});

/** Either one unlocks the two extra finishes. */
export const finishesUnlocked = (person: Person) => person.invitesUsed > 0 || person.wasInvited;

/**
 * Empties stored replies that name this person, everybody's or one person's. A repeated request would
 * otherwise still show them to somebody who can no longer open their rack. That it was done stays known.
 */
export const forgetReplies = (db: Db, { id, handle }: Person, to: string | null = null) =>
  db.rows(
    `update replies set body = '' where person_id <> $1 and ($3::text is null or person_id = $3)
       and position($2 in body) > 0`,
    [id, JSON.stringify({ handle }).slice(1, -1), to],
  );

export const byHandle = (db: Db, handle: string) =>
  first<Person>(db, `select ${personColumns} from people p where p.handle = $1`, [handle]);

/**
 * Whoever has this handle, if the viewer may open their rack. Unknown, private, hidden, blocked and
 * a wrong key all look the same, and all take the same one question to find out.
 */
export async function visiblePerson(
  db: Db,
  viewer: Person | null,
  handle: string,
  key?: string,
): Promise<Person> {
  const found = await first<Person>(
    db,
    `select ${personColumns} from people p
      where p.handle = $1
        and (may_see($2, p)
             or (p.visibility = 'link' and p.link_key = $3 and p.hidden_at is null
                 and not exists (select 1 from hidden_people h
                                  where h.person_id = p.id and h.other_id = $2 and h.kind = 'blocked')))`,
    [handle, viewer?.id ?? null, key ?? null],
  );
  if (!found) throw notFound();
  return found;
}
