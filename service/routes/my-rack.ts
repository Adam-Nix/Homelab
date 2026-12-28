import type { Finish, HardwareInput } from '~/api/contract/racks';
import { invalidField, notAllowed, notFound, taken } from '~/rules/problems';
import { token } from '~/rules/random';
import { screen } from '~/rules/screen';
import { MOST_STOPPED } from '~/rules/most';
import { first } from '../db';
import { finishesUnlocked } from '../people';
import { addItem, checkRoom, importItems, order, setOrder, touch, usableApp } from '../rack-edits';
import { on } from '../router';
import { myRackView } from '../views';

const needsUnlock = (finish: Finish) => finish === 'blueprint' || finish === 'oxide';

const describe = (hardware: HardwareInput[]) =>
  JSON.stringify(hardware.map((one) => [one.kind, one.system, one.memoryGb, one.storageTb]));

export const myRackRoutes = [
  on('getMyRack', 'member', ({ db, me }) => myRackView(db, me)),

  on('editRack', 'member', async ({ db, me, body, now }) => {
    const { visibility, finish, hardware } = body;
    if (finish && finish !== me.finish && needsUnlock(finish) && !finishesUnlocked(me)) throw notAllowed();
    await db.rows('update people set visibility = $2, finish = $3 where id = $1', [
      me.id,
      visibility ?? me.visibility,
      finish ?? me.finish,
    ]);
    if (hardware && describe(hardware) !== describe(me.hardware)) {
      const machines = hardware.map((one) => ({ ...one, id: `hw_${token(12)}` }));
      await db.rows('update people set hardware = $2 where id = $1', [me.id, JSON.stringify(machines)]);
      await db.rows('insert into hardware_changes (id, person_id, at) values ($1, $2, $3)', [
        token(12),
        me.id,
        now,
      ]);
      await db.rows(
        `delete from hardware_changes where person_id = $1
           and id not in (select id from hardware_changes where person_id = $1 order by at desc limit 12)`,
        [me.id],
      );
    }
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),

  on('resetLinkKey', 'member', async ({ db, me, now }) => {
    await db.rows('update people set link_key = $2 where id = $1', [me.id, token(18)]);
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),

  on('addItem', 'member', async (context) => {
    await addItem(context, context.body);
    return myRackView(context.db, context.me);
  }),

  on('importItems', 'member', async (context) => {
    context.limiter.attempt('imports', context.me.id);
    await importItems(context, context.body.items);
    return myRackView(context.db, context.me);
  }),

  on('editItem', 'member', async ({ db, me, params, body, now }) => {
    if (!(await order(db, me)).includes(params.id)) throw notFound();
    screen([['note', body.note]], body.acceptPrivacyWarning);
    await db.rows('update rack_items set note = $3 where id = $1 and person_id = $2', [
      params.id,
      me.id,
      body.note,
    ]);
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),

  on('removeItem', 'member', async ({ db, me, params, now }) => {
    const index = (await order(db, me)).indexOf(params.id);
    if (index === -1) throw notFound();
    await db.rows(
      `with gone as (delete from rack_items where id = $1 and person_id = $2 returning *)
       insert into stopped_items (id, person_id, app_id, stopped_at, old_id, old_index, old_note,
         old_added_at, old_credited_to)
       select $3, person_id, app_id, $4, id, $5, note, added_at, credited_to from gone`,
      [params.id, me.id, `stp_${token(12)}`, now, index],
    );
    // Everyone who opens the rack is sent all of these, so the oldest make room.
    await db.rows(
      `delete from stopped_items where person_id = $1 and id not in (
         select id from stopped_items where person_id = $1 order by stopped_at desc, id limit $2)`,
      [me.id, MOST_STOPPED],
    );
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),

  on('reorderItems', 'member', async ({ db, me, body, now }) => {
    const current = await order(db, me);
    const given = new Set(body.itemIds);
    if (body.itemIds.length !== current.length || !current.every((id) => given.has(id))) {
      throw invalidField('itemIds', 'List every app in your homelab once.');
    }
    await setOrder(db, me, body.itemIds);
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),

  on('editStopped', 'member', async ({ db, me, params, body, now }) => {
    const stopped = await first<{ appId: string; note: string; movedTo: string | null }>(
      db,
      `select app_id as "appId", note, moved_to as "movedTo" from stopped_items where id = $1 and person_id = $2`,
      [params.id, me.id],
    );
    if (!stopped) throw notFound();
    screen([['note', body.note]], body.acceptPrivacyWarning);
    const { movedToAppId } = body;
    if (movedToAppId && (movedToAppId === stopped.appId || !(await usableApp(db, me, movedToAppId)))) {
      throw invalidField('movedToAppId', 'Choose a different app that we know.');
    }
    await db.rows('update stopped_items set reason = $2, note = $3, moved_to = $4 where id = $1', [
      params.id,
      body.reason,
      body.note ?? stopped.note,
      movedToAppId === undefined ? stopped.movedTo : movedToAppId,
    ]);
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),

  on('restoreStopped', 'member', async ({ db, me, params, now }) => {
    const stopped = await first<{ id: string; index: number; inRack: boolean }>(
      db,
      `select old_id as id, old_index as index, exists (
         select 1 from rack_items i where i.person_id = s.person_id and i.app_id = s.app_id) as "inRack"
       from stopped_items s where s.id = $1 and s.person_id = $2`,
      [params.id, me.id],
    );
    if (!stopped) throw notFound();
    if (stopped.inRack) throw taken('That app is already in your homelab.');
    await checkRoom(db, me);
    const ids = await order(db, me);
    await db.rows(
      `with back as (delete from stopped_items where id = $1 returning *)
       insert into rack_items (id, person_id, app_id, position, note, credited_to, added_at)
       select old_id, person_id, app_id,
         coalesce((select max(position) from rack_items i where i.person_id = back.person_id), 0) + 1,
         old_note, old_credited_to, old_added_at from back`,
      [params.id],
    );
    await setOrder(db, me, ids.toSpliced(Math.min(stopped.index, ids.length), 0, stopped.id));
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),

  on('deleteStopped', 'member', async ({ db, me, params, now }) => {
    const gone = await first(db, 'delete from stopped_items where id = $1 and person_id = $2 returning id', [
      params.id,
      me.id,
    ]);
    if (!gone) throw notFound();
    await touch(db, me.id, now);
    return myRackView(db, me);
  }),
];
