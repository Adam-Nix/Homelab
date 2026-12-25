import type { Roundup } from '~/api/contract/account';
import type { AppRef } from '~/api/contract/catalogue';
import type { PersonRef } from '~/api/contract/racks';
import { figure, sizeOf } from '~/rules/figures';
import type { Db } from './db';
import { groupsOf, minimum, rankedApps } from './figures';
import type { Person } from './people';
import { appsOf, changesOf } from './views';

const DAY = 86_400_000;

/** The last whole week, from a Monday to the next, at midnight UTC. */
export function lastWeek(now: Date): { from: Date; until: Date } {
  const until = new Date(now);
  until.setUTCHours(0, 0, 0, 0);
  // Sunday is 0, and the week starts on Monday.
  until.setUTCDate(until.getUTCDate() - ((until.getUTCDay() + 6) % 7));
  return { from: new Date(until.getTime() - 7 * DAY), until };
}

const bands = { small: 0, medium: 1, large: 2 };

/** Similar: at least two apps in common and at most one size apart, as `isSimilar` has it. */
async function similarTo(db: Db, me: Person): Promise<string[]> {
  const mine = await appsOf(db, me);
  const rows = await db.rows<{ id: string }>(
    `select r.person_id as id from counted_racks r join counted_items i on i.person_id = r.person_id
      where i.app_id = any($1) and r.person_id <> $2 group by r.person_id
     having count(*) >= 2
        and abs((case when r.apps >= 16 then 2 when r.apps >= 6 then 1 else 0 end) - $3::int) <= 1`,
    [mine.map((app) => app.id), me.id, bands[sizeOf(mine.length)]],
  );
  return rows.map((row) => row.id);
}

export async function roundupFor(db: Db, me: Person, now: Date): Promise<Roundup> {
  const { from, until } = lastWeek(now);
  const similar = await similarTo(db, me);
  const added = await groupsOf(
    db,
    `select array_agg(app_id) as ids from counted_items
      where person_id = any($1) and added_at >= $2 and added_at < $3 group by person_id`,
    [similar, from, until],
  );
  const leaving = await groupsOf(
    db,
    `select array_agg(app_id) as ids from counted_stops
      where person_id = any($1) and stopped_at >= $2 and stopped_at < $3 group by person_id`,
    [similar, from, until],
  );
  const followed = await db.rows<{ app: AppRef; running: number; joined: number }>(
    `select app_ref(a) as app, count(i.person_id)::int as running,
       (count(i.person_id) filter (where i.added_at >= $2 and i.added_at < $3))::int as joined
     from follows_apps f join apps a on a.id = f.app_id
     left join counted_items i on i.app_id = a.id and i.person_id <> $1
     where f.person_id = $1 group by a.id, f.place order by f.place`,
    [me.id, from, until],
  );
  // People are named only as they are now: someone who has since hidden their rack drops out.
  const people = await db.rows<{ id: string; person: PersonRef }>(
    `select p.id, person_ref(p) as person from follows_people f join people p on p.id = f.followed
      where f.follower = $1 and may_see($1, p) and not set_apart($1, p) order by f.place`,
    [me.id],
  );
  const changes = await changesOf(
    db,
    people.map((one) => one.id),
    from,
    until,
  );
  return {
    weekStart: from.toISOString(),
    weekEnd: until.toISOString(),
    similarSetups: figure(similar.length, similar.length, minimum),
    added: await rankedApps(db, added, similar.length),
    leaving: await rankedApps(db, leaving, similar.length),
    followedApps: followed.map(({ app, running, joined }) => ({
      app,
      addedBy: figure(joined, running, minimum),
    })),
    people: people.flatMap(({ id, person }) => {
      const theirs = changes.get(id);
      return theirs ? [{ person, changes: theirs }] : [];
    }),
  };
}
