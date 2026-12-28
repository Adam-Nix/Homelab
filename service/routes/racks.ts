import type { SetupSize } from '~/api/contract/racks';
import { cursorAt, pageOf } from '~/rules/paging';
import { fold } from '~/rules/text';
import { type Person, personColumns, visiblePerson } from '../people';
import { on } from '../router';
import { appsOf, rackView, summaries } from '../views';
import { anywhere } from './catalogue';

/** The fewest and the most apps of each size, as `sizeOf` has them. */
const sizes: Record<SetupSize, [number, number]> = { small: [1, 5], medium: [6, 15], large: [16, 100_000] };

export const rackRoutes = [
  on('exploreRacks', 'visitor', async ({ db, me, query }) => {
    const { start, limit } = pageOf(query);
    const [fewest, most] = query.size ? sizes[query.size] : [1, 100_000];
    const search = fold(query.q?.trim() ?? '');
    const found = await db.rows<Person>(
      `select ${personColumns} from people p
        where p.visibility = 'public' and p.hidden_at is null and not set_apart($1, p)
          -- A rack with nothing in it has nothing to look at yet.
          and (select count(*) from rack_items i where i.person_id = p.id) between $2 and $3
          and ($4 = '%%' or p.search like $4 or exists (
                select 1 from rack_items i join apps a on a.id = i.app_id
                 where i.person_id = p.id and a.search_name like $4))
          and ($5::text is null or exists (
                select 1 from rack_items i join apps a on a.id = i.app_id where i.person_id = p.id and a.slug = $5))
          and ($6::text is null or p.hardware @> jsonb_build_array(jsonb_build_object('kind', $6::text)))
          and ($7::text is null or exists (
                select 1 from rack_items i join apps a on a.id = i.app_id where i.person_id = p.id and a.category = $7))
        order by p.updated_at desc, p.handle offset $8 limit $9`,
      [
        me?.id ?? null,
        fewest,
        most,
        anywhere(search),
        query.app ?? null,
        query.hardware ?? null,
        query.purpose ?? null,
        start,
        limit + 1,
      ],
    );
    return {
      items: await summaries(db, found.slice(0, limit), me),
      nextCursor: found.length > limit ? cursorAt(start + limit) : null,
    };
  }),

  on('getRack', 'visitor', async ({ db, me, params, query }) =>
    rackView(db, await visiblePerson(db, me, params.handle, query.key), me),
  ),

  on('compareRacks', 'visitor', async ({ db, me, params }) => {
    const a = await visiblePerson(db, me, params.handle);
    const b = await visiblePerson(db, me, params.other);
    const inA = await appsOf(db, a);
    const inB = await appsOf(db, b);
    const without = (apps: typeof inA, others: typeof inA) => {
      const ids = new Set(others.map((app) => app.id));
      return apps.filter((app) => !ids.has(app.id));
    };
    const onlyA = without(inA, inB);
    const onlyB = without(inB, inA);
    const popular = new Map(
      (
        await db.rows<{ id: string; racks: number }>(
          'select app_id as id, count(*)::int as racks from counted_items where app_id = any($1) group by app_id',
          [[...onlyA, ...onlyB].map((app) => app.id)],
        )
      ).map((row) => [row.id, row.racks]),
    );
    const suggest = (apps: typeof inA) =>
      [...apps].sort((x, y) => (popular.get(y.id) ?? 0) - (popular.get(x.id) ?? 0)).slice(0, 5);
    const [first, second] = await summaries(db, [a, b], me);
    if (!first || !second) throw new Error('A homelab that was just found is not there.');
    return {
      a: first,
      b: second,
      shared: without(inA, onlyA),
      onlyA,
      onlyB,
      suggestions: { forA: suggest(onlyB), forB: suggest(onlyA) },
    };
  }),
];
