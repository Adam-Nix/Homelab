import type { AppRef } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';
import { machineOf } from '~/rules/machines';
import { MOST } from '~/rules/most';
import { invalidField, taken } from '~/rules/problems';
import { token } from '~/rules/random';
import { screen } from '~/rules/screen';
import { cableFor, fold } from '~/rules/text';
import { type Db, first, one } from './db';
import { notify } from './notify';
import type { Person } from './people';
import type { Change } from './router';

export type RackChange = Change & { me: Person };

/** Marks the rack as changed, which gives it a new ETag. */
export const touch = (db: Db, personId: string, now: Date) =>
  db.rows('update people set version = version + 1, updated_at = $2 where id = $1', [personId, now]);

function screenItem(input: AddItem, prefix = ''): void {
  screen(
    [
      [`${prefix}note`, input.note],
      [`${prefix}custom.name`, input.custom?.name],
      [`${prefix}custom.summary`, input.custom?.summary],
    ],
    input.acceptPrivacyWarning,
  );
}

/**
 * The app with this id, if `me` may point at it: a catalogue app, or one they typed in. Another
 * person’s typed-in app is theirs, and goes when their account does.
 */
export async function usableApp(db: Db, me: Person, id: string): Promise<AppRef | undefined> {
  const row = await first<{ app: AppRef }>(
    db,
    'select app_ref(a) as app from apps a where a.id = $1 and (a.slug is not null or a.created_by = $2)',
    [id, me.id],
  );
  return row?.app;
}

/** What is in the rack, for telling whether an app is there already. */
async function contents(db: Db, me: Person) {
  const rows = await db.rows<{ id: string; name: string }>(
    'select a.id, a.search_name as name from rack_items i join apps a on a.id = i.app_id where i.person_id = $1',
    [me.id],
  );
  return { ids: new Set(rows.map((row) => row.id)), names: new Set(rows.map((row) => row.name)) };
}

/** The app an `AddItem` names, and whether the rack already has it. */
async function resolveApp(
  { db, me }: RackChange,
  input: AddItem,
  inRack: Awaited<ReturnType<typeof contents>>,
  prefix = '',
): Promise<{ app: AppRef; inRack: boolean }> {
  if ((input.appId === undefined) === (input.custom === undefined)) {
    throw invalidField(`${prefix}appId`, 'Choose an app, or describe one of your own.');
  }
  if (input.custom) {
    const { name, category, summary = '', caution = null } = input.custom;
    const id = `own_${token(12)}`;
    const app: AppRef = { id, slug: null, name, summary, category, cable: cableFor(name), caution };
    return { app, inRack: inRack.names.has(fold(name)) };
  }
  const app = await usableApp(db, me, input.appId ?? '');
  if (!app) throw invalidField(`${prefix}appId`, 'That app is not one we know.');
  return { app, inRack: inRack.ids.has(app.id) };
}

/** Whose rack the idea came from, if the person can see that rack and it runs the app. */
async function creditable(db: Db, me: Person, handle: string | undefined, appId: string) {
  if (!handle) return null;
  const from = await first<{ id: string }>(
    db,
    `select p.id from people p join rack_items i on i.person_id = p.id and i.app_id = $3
      where p.handle = $1 and p.id <> $2 and may_see($2, p)`,
    [handle, me.id, appId],
  );
  return from?.id ?? null;
}

/** Puts an app at the top of the rack. `from` is the handle of whoever gave them the idea. */
export async function putOnTop(
  change: RackChange,
  app: AppRef,
  note: string,
  from: string | undefined,
  hostId?: string,
): Promise<void> {
  const { db, me, now } = change;
  if (app.slug === null) {
    await db.rows(
      `insert into apps (id, created_by, name, summary, category, cable, caution, search_name, search)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict (id) do nothing`,
      [
        app.id,
        me.id,
        app.name,
        app.summary,
        app.category,
        app.cable,
        app.caution,
        fold(app.name),
        fold(`${app.name} ${app.summary}`),
      ],
    );
  }
  const creditedTo = await creditable(db, me, from, app.id);
  await db.rows(
    `insert into rack_items (id, person_id, app_id, position, note, credited_to, added_at, host_id)
     values ($1, $2, $3, coalesce((select min(position) from rack_items where person_id = $2), 1) - 1, $4, $5, $6, $7)`,
    [`itm_${token(12)}`, me.id, app.id, note, creditedTo, now, machineOf(me.hardware, { hostId })],
  );
  // An app that is running again is neither wanted nor stopped.
  await db.rows('delete from stopped_items where person_id = $1 and app_id = $2', [me.id, app.id]);
  await db.rows('delete from wants where person_id = $1 and app_id = $2', [me.id, app.id]);
  if (creditedTo) await notify(change, creditedTo, 'copied', me, app.id);
}

const refuseBeyond = (count: number) => {
  if (count > MOST) throw invalidField('appId', `A homelab holds ${MOST} apps at most.`);
};

/** Refuses when there is no room for one more. */
export async function checkRoom(db: Db, me: Person): Promise<void> {
  refuseBeyond((await contents(db, me)).ids.size + 1);
}

export async function addItem(change: RackChange, input: AddItem): Promise<void> {
  screenItem(input);
  const { db, me, now } = change;
  const inRack = await contents(db, me);
  const { app, inRack: already } = await resolveApp(change, input, inRack);
  if (already) throw taken('That app is already in your homelab.');
  refuseBeyond(inRack.ids.size + 1);
  await putOnTop(change, app, input.note ?? '', input.creditedTo, input.hostId);
  await touch(db, me.id, now);
}

/** All or nothing: every entry is checked first. Apps already there are left alone. */
export async function importItems(change: RackChange, inputs: AddItem[]): Promise<void> {
  const { db, me, now } = change;
  const inRack = await contents(db, me);
  const seen = new Set<string>();
  const fresh: { input: AddItem; app: AppRef }[] = [];
  for (const [index, input] of inputs.entries()) {
    screenItem(input, `items.${index}.`);
    const { app, inRack: already } = await resolveApp(change, input, inRack, `items.${index}.`);
    const key = input.custom ? `name:${fold(app.name)}` : app.id;
    if (already || seen.has(key)) continue;
    seen.add(key);
    fresh.push({ input, app });
  }
  refuseBeyond(inRack.ids.size + fresh.length);
  // Added from the last to the first, so that the first given ends up on top.
  for (const { input, app } of fresh.reverse())
    await putOnTop(change, app, input.note ?? '', input.creditedTo, input.hostId);
  if (fresh.length > 0) await touch(db, me.id, now);
}

/** Writes the whole order down again, from the top. */
export const setOrder = (db: Db, me: Person, itemIds: string[]) =>
  db.rows(
    `update rack_items i set position = given.nth
       from unnest($2::text[]) with ordinality as given(id, nth) where i.id = given.id and i.person_id = $1`,
    [me.id, itemIds],
  );

export const order = async (db: Db, me: Person): Promise<string[]> =>
  (
    await one<{ ids: string[] }>(
      db,
      'select array(select id from rack_items where person_id = $1 order by position) as ids',
      [me.id],
    )
  ).ids;
