import type { Pool } from 'pg';
import type { AppPage, AppRef, Related } from '~/api/contract/catalogue';
import type { StopReason } from '~/api/contract/catalogue';
import { appConfig } from '~/app.config';
import { type Backed, ranked, reasonBreakdown } from '~/rules/figures';
import { type Db, one, transaction } from './db';

export const minimum = appConfig.minimumRacksForFigures;

/** With fewer racks than this behind a list, an entry needs three of them to be named. */
const SMALL = 50;
const FEWEST = 3;

function withoutRare<T extends { count: number }>(list: Backed<{ items: T[] }>): Backed<{ items: T[] }> {
  if (list.status !== 'ok' || list.basis >= SMALL) return list;
  return { ...list, items: list.items.filter((entry) => entry.count >= FEWEST) };
}

/** A ranked list of apps. Each group is what one rack or person contributes. */
export async function rankedApps(db: Db, groups: string[][], basis: number): Promise<Related> {
  const list = withoutRare(ranked(groups, basis, minimum));
  if (list.status !== 'ok') return list;
  const rows = await db.rows<{ id: string; app: AppRef }>(
    'select a.id, app_ref(a) as app from apps a where a.id = any($1)',
    [list.items.map((entry) => entry.key)],
  );
  const apps = new Map(rows.map((row) => [row.id, row.app]));
  return {
    status: 'ok',
    basis: list.basis,
    items: list.items.flatMap(({ key, count }) => {
      const app = apps.get(key);
      return app ? [{ app, racks: count }] : [];
    }),
  };
}

export function stopReasons(reasons: (StopReason | null)[]): AppPage['stopReasons'] {
  const list = withoutRare(reasonBreakdown(reasons, minimum));
  if (list.status !== 'ok') return list;
  return {
    status: 'ok',
    basis: list.basis,
    items: list.items.map(({ key, count }) => ({ reason: key, people: count })),
  };
}

export const groupsOf = async (db: Db, text: string, values: unknown[]): Promise<string[][]> =>
  (await db.rows<{ ids: string[] }>(text, values)).map((row) => row.ids);

export const countOf = async (db: Db, text: string, values: unknown[]): Promise<number> =>
  (await one<{ count: number }>(db, text, values)).count;

/**
 * Copies what the figures may count: the racks anyone can open, and in them only catalogue apps.
 * What somebody typed in is theirs, and naming it in a list would tell others about it.
 */
export async function countRacks(pool: Pool): Promise<void> {
  await transaction(pool, { readOnly: false }, async (db) => {
    await db.rows('delete from counted_racks');
    await db.rows(
      `insert into counted_racks (person_id, apps)
       select p.id, (select count(*) from rack_items i where i.person_id = p.id) from people p
        where p.visibility = 'public' and p.hidden_at is null`,
    );
    await db.rows(
      `insert into counted_items (person_id, app_id, added_at)
       select i.person_id, i.app_id, i.added_at from rack_items i
         join counted_racks r on r.person_id = i.person_id
         join apps a on a.id = i.app_id where a.slug is not null`,
    );
    await db.rows(
      `insert into counted_stops (person_id, app_id, reason, moved_to, stopped_at)
       select s.person_id, s.app_id, s.reason, m.id, s.stopped_at from stopped_items s
         join counted_racks r on r.person_id = s.person_id
         join apps a on a.id = s.app_id
         left join apps m on m.id = s.moved_to and m.slug is not null
        where a.slug is not null`,
    );
  });
}
