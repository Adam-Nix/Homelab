import { MOST } from '~/rules/most';
import type { Following, HiddenPeople, Want } from '~/api/contract/account';
import type { AppRef } from '~/api/contract/catalogue';
import type { PersonRef } from '~/api/contract/racks';
import { invalidField, notFound, taken } from '~/rules/problems';
import { token } from '~/rules/random';
import { type Db, first, one } from '../db';
import { notify } from '../notify';
import { type Person, byHandle, visiblePerson } from '../people';
import { checkRoom, putOnTop, touch, usableApp } from '../rack-edits';
import { on } from '../router';
import { myRackView } from '../views';

/** What a person keeps: things to try, whom and what they follow, and whom they have hidden. */
export async function wantsView(db: Db, me: Person): Promise<Want[]> {
  // Whoever it came from is named only while their rack is still one you could open.
  const rows = await db.rows<Omit<Want, 'savedAt'> & { savedAt: Date }>(
    `select w.id, app_ref(a) as app, person_ref(p) as from, w.saved_at as "savedAt"
       from wants w join apps a on a.id = w.app_id
       left join people p on p.id = w.seen_with and may_see($1, p)
      where w.person_id = $1 order by w.saved_at desc, w.id`,
    [me.id],
  );
  return rows.map((row) => ({ ...row, savedAt: row.savedAt.toISOString() }));
}

export async function followingView(db: Db, me: Person): Promise<Following> {
  const people = await db.rows<{ person: PersonRef }>(
    `select person_ref(p) as person from follows_people f join people p on p.id = f.followed
      where f.follower = $1 and may_see($1, p) order by f.place`,
    [me.id],
  );
  const apps = await db.rows<{ app: AppRef }>(
    `select app_ref(a) as app from follows_apps f join apps a on a.id = f.app_id
      where f.person_id = $1 order by f.place`,
    [me.id],
  );
  return { people: people.map((row) => row.person), apps: apps.map((row) => row.app) };
}

/**
 * Everyone stays listed, so a block or mute can always be undone. Someone whose
 * rack cannot be opened goes by the handle alone, which the caller already had.
 */
export async function hiddenView(db: Db, me: Person): Promise<HiddenPeople> {
  const rows = await db.rows<{ kind: 'blocked' | 'muted'; person: PersonRef }>(
    `select h.kind, case when may_see($1, p) then person_ref(p)
         else json_build_object('handle', p.handle, 'displayName', p.handle, 'sample', false) end as person
       from hidden_people h join people p on p.id = h.other_id where h.person_id = $1 order by h.place`,
    [me.id],
  );
  const of = (kind: string) => rows.filter((row) => row.kind === kind).map((row) => row.person);
  return { blocked: of('blocked'), muted: of('muted') };
}

/** Two people following and blocking each other take turns, so that no follow slips past a block. */
const takeTurns = (db: Db, ...handles: [string, string]) =>
  db.rows('select pg_advisory_xact_lock(hashtextextended($1, 0))', [handles.sort().join(' ')]);

async function hide(db: Db, me: Person, handle: string, kind: 'blocked' | 'muted') {
  if (handle === me.handle) throw invalidField('handle', 'This cannot be done to yourself.');
  await takeTurns(db, me.handle, handle);
  const other = await byHandle(db, handle);
  if (!other) throw notFound();
  await db.rows(
    'insert into hidden_people (person_id, other_id, kind) values ($1, $2, $3) on conflict do nothing',
    [me.id, other.id, kind],
  );
  if (kind === 'blocked') {
    await db.rows(
      'delete from follows_people where (follower = $1 and followed = $2) or (follower = $2 and followed = $1)',
      [me.id, other.id],
    );
  }
  return hiddenView(db, me);
}

async function unhide(db: Db, me: Person, handle: string, kind: 'blocked' | 'muted') {
  await db.rows(
    `delete from hidden_people where person_id = $1 and kind = $3
       and other_id = (select id from people where handle = $2)`,
    [me.id, handle, kind],
  );
  return hiddenView(db, me);
}

async function catalogueId(db: Db, slug: string): Promise<string> {
  const app = await first<{ id: string }>(db, 'select id from apps where slug = $1', [slug]);
  if (!app) throw notFound();
  return app.id;
}

const inRack = async (db: Db, me: Person, appId: string) =>
  (
    await one<{ yes: boolean }>(
      db,
      'select exists (select 1 from rack_items where person_id = $1 and app_id = $2) as yes',
      [me.id, appId],
    )
  ).yes;

export const listRoutes = [
  on('listWants', 'member', async ({ db, me }) => ({ items: await wantsView(db, me) })),

  on('addWant', 'member', async ({ db, me, body, now }) => {
    if (!(await usableApp(db, me, body.appId))) throw invalidField('appId', 'That app is not one we know.');
    if (await inRack(db, me, body.appId)) throw taken('That app is already in your homelab.');
    const { saved } = await one<{ saved: number }>(
      db,
      'select count(*)::int as saved from wants where person_id = $1 and app_id <> $2',
      [me.id, body.appId],
    );
    if (saved >= MOST) throw invalidField('appId', `This list holds ${MOST} apps at most.`);
    await db.rows(
      `insert into wants (id, person_id, app_id, seen_with, saved_at)
       values ($1, $2, $3, (select p.id from people p where p.handle = $4 and p.id <> $2 and may_see($2, p)), $5)
       on conflict (person_id, app_id) do nothing`,
      [`want_${token(12)}`, me.id, body.appId, body.from ?? null, now],
    );
    return { items: await wantsView(db, me) };
  }),

  on('removeWant', 'member', async ({ db, me, params }) => {
    const gone = await first(db, 'delete from wants where id = $1 and person_id = $2 returning id', [
      params.id,
      me.id,
    ]);
    if (!gone) throw notFound();
    return { items: await wantsView(db, me) };
  }),

  on('installWant', 'member', async (context) => {
    const { db, me, params, now } = context;
    const want = await first<{ app: AppRef; from: string | null }>(
      db,
      `delete from wants w using apps a where w.id = $1 and w.person_id = $2 and a.id = w.app_id
       returning app_ref(a) as app, (select handle from people where id = w.seen_with) as from`,
      [params.id, me.id],
    );
    if (!want) throw notFound();
    if (!(await inRack(db, me, want.app.id))) {
      await checkRoom(db, me);
      await putOnTop(context, want.app, '', want.from ?? undefined);
      await touch(db, me.id, now);
    }
    return myRackView(db, me);
  }),

  on('getFollowing', 'member', ({ db, me }) => followingView(db, me)),

  on('followPerson', 'member', async (context) => {
    const { db, me, params, limiter } = context;
    if (params.handle === me.handle) throw invalidField('handle', 'You cannot follow yourself.');
    limiter.attempt('follows', me.id);
    await takeTurns(db, me.handle, params.handle);
    const other = await visiblePerson(db, me, params.handle);
    const blocked = await first(
      db,
      `select 1 from hidden_people where person_id = $1 and other_id = $2 and kind = 'blocked'`,
      [me.id, other.id],
    );
    if (blocked) throw invalidField('handle', 'Unblock them first.');
    const isNew = await first(
      db,
      'insert into follows_people (follower, followed) values ($1, $2) on conflict do nothing returning follower',
      [me.id, other.id],
    );
    if (isNew) await notify(context, other.id, 'followed', me);
    return followingView(db, me);
  }),

  on('unfollowPerson', 'member', async ({ db, me, params }) => {
    await db.rows(
      'delete from follows_people where follower = $1 and followed = (select id from people where handle = $2)',
      [me.id, params.handle],
    );
    return followingView(db, me);
  }),

  on('followApp', 'member', async ({ db, me, params }) => {
    await db.rows('insert into follows_apps (person_id, app_id) values ($1, $2) on conflict do nothing', [
      me.id,
      await catalogueId(db, params.slug),
    ]);
    return followingView(db, me);
  }),

  on('unfollowApp', 'member', async ({ db, me, params }) => {
    await db.rows('delete from follows_apps where person_id = $1 and app_id = $2', [
      me.id,
      await catalogueId(db, params.slug),
    ]);
    return followingView(db, me);
  }),

  on('getHiddenPeople', 'member', ({ db, me }) => hiddenView(db, me)),
  on('blockPerson', 'member', ({ db, me, params }) => hide(db, me, params.handle, 'blocked')),
  on('unblockPerson', 'member', ({ db, me, params }) => unhide(db, me, params.handle, 'blocked')),
  on('mutePerson', 'member', ({ db, me, params }) => hide(db, me, params.handle, 'muted')),
  on('unmutePerson', 'member', ({ db, me, params }) => unhide(db, me, params.handle, 'muted')),
];
