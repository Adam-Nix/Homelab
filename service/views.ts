import type { AppRef } from '~/api/contract/catalogue';
import type { Change, MyRack, PersonRef, Rack, RackSummary, StoppedItem } from '~/api/contract/racks';
import { sizeOf } from '~/rules/figures';
import { type Db, one } from './db';
import { type Person, byHandle, personRef } from './people';

const iso = (date: Date) => date.toISOString();

interface ItemRow {
  id: string;
  app: AppRef;
  note: string;
  addedAt: Date;
  creditedTo: PersonRef | null;
  hostId: string | null;
}

/** Top first. A credit is given only while the reader could open that person's rack. */
async function itemsOf(db: Db, owner: Person, viewer: Person | null) {
  const rows = await db.rows<ItemRow>(
    `select i.id, app_ref(a) as app, i.note, i.added_at as "addedAt", person_ref(c) as "creditedTo",
       i.host_id as "hostId"
       from rack_items i join apps a on a.id = i.app_id
       left join people c on c.id = i.credited_to and may_see($2, c)
      where i.person_id = $1 order by i.position`,
    [owner.id, viewer?.id ?? null],
  );
  return rows.map((row) => ({ ...row, addedAt: iso(row.addedAt) }));
}

async function stoppedOf(db: Db, owner: Person): Promise<StoppedItem[]> {
  const rows = await db.rows<Omit<StoppedItem, 'stoppedAt'> & { stoppedAt: Date }>(
    `select s.id, app_ref(a) as app, s.reason, s.note, app_ref(m) as "movedTo", s.stopped_at as "stoppedAt"
       from stopped_items s join apps a on a.id = s.app_id left join apps m on m.id = s.moved_to
      where s.person_id = $1 order by s.stopped_at desc, s.id`,
    [owner.id],
  );
  return rows.map((row) => ({ ...row, stoppedAt: iso(row.stoppedAt) }));
}

/** What happened to these racks from one moment until another, newest first and at most twelve each. */
export async function changesOf(
  db: Db,
  personIds: string[],
  from: Date | null = null,
  until: Date | null = null,
): Promise<Map<string, Change[]>> {
  const rows = await db.rows<Omit<Change, 'at'> & { at: Date; personId: string }>(
    `select * from (
       select c.*, row_number() over (partition by c."personId" order by c.at desc, c.id) as nth from (
         select 'added-' || i.id as id, 'added' as kind, i.person_id as "personId", app_ref(a) as app, i.added_at as at
           from rack_items i join apps a on a.id = i.app_id where i.person_id = any($1)
         union all
         select 'stopped-' || s.id, 'stopped', s.person_id, app_ref(a), s.stopped_at
           from stopped_items s join apps a on a.id = s.app_id where s.person_id = any($1)
         union all
         select 'hardware-' || h.id, 'hardware', h.person_id, null, h.at
           from hardware_changes h where h.person_id = any($1)
       ) c where ($2::timestamptz is null or c.at >= $2) and ($3::timestamptz is null or c.at < $3)
     ) numbered where nth <= 12 order by nth`,
    [personIds, from, until],
  );
  const byPerson = new Map<string, Change[]>();
  for (const { id, kind, app, at, personId } of rows) {
    const list = byPerson.get(personId) ?? [];
    list.push({ id, kind, app, at: iso(at) });
    byPerson.set(personId, list);
  }
  return byPerson;
}

interface Between {
  followers: number;
  isFollowing: boolean;
  isMuted: boolean;
  isBlocked: boolean;
  wantedAppIds: string[];
  ownAppIds: string[];
}

/** A rack as `viewer` sees it. The link key is not part of this. */
export async function rackView(db: Db, owner: Person, viewer: Person | null): Promise<Rack> {
  const items = await itemsOf(db, owner, viewer);
  const stopped = await stoppedOf(db, owner);
  const changes = await changesOf(db, [owner.id]);
  const { followers, ...between } = await one<Between>(
    db,
    `select (select count(*)::int from follows_people where followed = $1) as followers,
       exists (select 1 from follows_people where follower = $2 and followed = $1) as "isFollowing",
       exists (select 1 from hidden_people where person_id = $2 and other_id = $1 and kind = 'muted') as "isMuted",
       exists (select 1 from hidden_people where person_id = $2 and other_id = $1 and kind = 'blocked') as "isBlocked",
       array(select app_id from wants where person_id = $2) as "wantedAppIds",
       array(select app_id from rack_items where person_id = $2 order by position) as "ownAppIds"`,
    [owner.id, viewer?.id ?? null],
  );
  const isOwner = viewer?.id === owner.id;
  return {
    owner: { ...personRef(owner), bio: owner.bio, joinedAt: iso(owner.joinedAt) },
    visibility: owner.visibility,
    finish: owner.finish,
    hardware: owner.hardware,
    items,
    stopped,
    changes: changes.get(owner.id) ?? [],
    followers,
    updatedAt: iso(owner.updatedAt),
    // Nobody but the owner is told.
    ...(isOwner && { hidden: owner.hidden }),
    viewer: { isOwner, ...between },
  };
}

/** The owner's own copy as it is now, with the secret part of a link-only address. */
export async function myRackView(db: Db, me: Person): Promise<MyRack> {
  const now = await byHandle(db, me.handle);
  if (!now) throw new Error('Somebody signed in has no row.');
  return { ...(await rackView(db, now, now)), linkKey: now.linkKey };
}

/** Small drawings of racks for lists, in the order given. */
export async function summaries(db: Db, owners: Person[], viewer: Person | null): Promise<RackSummary[]> {
  const rows = await db.rows<{
    personId: string;
    appCount: number;
    topApps: AppRef[] | null;
    shared: number;
  }>(
    `select i.person_id as "personId", count(*)::int as "appCount",
       json_agg(app_ref(a) order by i.position) filter (where i.nth <= 6) as "topApps",
       count(mine.app_id)::int as shared
     from (select *, row_number() over (partition by person_id order by position) as nth
             from rack_items where person_id = any($1)) i
     join apps a on a.id = i.app_id
     left join rack_items mine on mine.person_id = $2 and mine.app_id = i.app_id
     group by i.person_id`,
    [owners.map((owner) => owner.id), viewer?.id ?? null],
  );
  const byPerson = new Map(rows.map((row) => [row.personId, row]));
  return owners.map((owner) => {
    const row = byPerson.get(owner.id);
    const appCount = row?.appCount ?? 0;
    return {
      owner: personRef(owner),
      bio: owner.bio,
      finish: owner.finish,
      hardware: owner.hardware,
      appCount,
      size: sizeOf(appCount),
      topApps: row?.topApps ?? [],
      sharedWithYou: owner.id === viewer?.id ? 0 : (row?.shared ?? 0),
      updatedAt: iso(owner.updatedAt),
    };
  });
}

/** The apps in a rack, from the top. */
export async function appsOf(db: Db, owner: Person): Promise<AppRef[]> {
  const rows = await db.rows<{ app: AppRef }>(
    `select app_ref(a) as app from rack_items i join apps a on a.id = i.app_id
      where i.person_id = $1 order by i.position`,
    [owner.id],
  );
  return rows.map((row) => row.app);
}
