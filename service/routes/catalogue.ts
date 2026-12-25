import type { AppPage, AppRef, StopReason } from '~/api/contract/catalogue';
import { figure } from '~/rules/figures';
import { notFound } from '~/rules/problems';
import { cursorAt, pageOf } from '~/rules/paging';
import { fold } from '~/rules/text';
import { type Db, first, one } from '../db';
import { countOf, groupsOf, minimum, rankedApps, stopReasons } from '../figures';
import type { Person } from '../people';
import { on } from '../router';

/** Text to look for anywhere, with nothing in it read as a pattern. */
export const anywhere = (text: string) => `%${text.replace(/[\\%_]/g, String.raw`\$&`)}%`;

interface AppRow {
  id: string;
  app: AppRef;
  slug: string;
  images: string[];
  description: string;
  officialUrl: string;
  similar: string[];
}

const NOTES = 6;

async function appPage(db: Db, slug: string, me: Person | null): Promise<AppPage> {
  const entry = await first<AppRow>(
    db,
    `select a.id, app_ref(a) as app, a.slug, a.images, a.description, a.official_url as "officialUrl",
       a.similar_to as similar from apps a where a.slug = $1`,
    [slug],
  );
  if (!entry) throw notFound();
  const { id } = entry;
  const viewer = me?.id ?? null;

  const running = await countOf(db, 'select count(*)::int from counted_items where app_id = $1', [id]);
  const alongside = await groupsOf(
    db,
    `select array_agg(other.app_id) as ids from counted_items mine
       join counted_items other on other.person_id = mine.person_id and other.app_id <> mine.app_id
      where mine.app_id = $1 group by mine.person_id`,
    [id],
  );
  const from = await groupsOf(
    db,
    'select array_agg(app_id) as ids from counted_stops where moved_to = $1 group by person_id',
    [id],
  );
  const to = await groupsOf(
    db,
    'select array[moved_to] as ids from counted_stops where app_id = $1 and moved_to is not null',
    [id],
  );
  const reasons = await db.rows<{ reason: StopReason | null }>(
    'select reason from counted_stops where app_id = $1',
    [id],
  );

  // One person speaking under their own name, so these are as they are now and follow who may be seen.
  const speaking = `p.visibility = 'public' and p.hidden_at is null and not set_apart($2, p)`;
  const keepNotes = await db.rows<AppPage['keepNotes'][number]>(
    `select p.handle, p.display_name as "displayName", i.note from rack_items i join people p on p.id = i.person_id
      where i.app_id = $1 and i.note <> '' and ${speaking} order by i.added_at desc, i.id limit ${NOTES}`,
    [id, viewer],
  );
  const stopNotes = await db.rows<AppPage['stopNotes'][number]>(
    `select p.handle, p.display_name as "displayName", s.note, s.reason from stopped_items s
       join people p on p.id = s.person_id
      where s.app_id = $1 and s.note <> '' and ${speaking} order by s.stopped_at desc, s.id limit ${NOTES}`,
    [id, viewer],
  );
  const similar = await db.rows<{ app: AppRef }>(
    `select app_ref(a) as app from unnest($1::text[]) with ordinality as wanted(slug, nth)
       join apps a on a.slug = wanted.slug order by nth`,
    [entry.similar],
  );
  const between = await one<AppPage['viewer']>(
    db,
    `select exists (select 1 from follows_apps where person_id = $1 and app_id = $2) as "isFollowing",
       exists (select 1 from wants where person_id = $1 and app_id = $2) as "isWanted",
       exists (select 1 from rack_items where person_id = $1 and app_id = $2) as "isInRack"`,
    [viewer, id],
  );

  return {
    app: { ...entry.app, slug: entry.slug, images: entry.images },
    description: entry.description,
    officialUrl: entry.officialUrl,
    racks: figure(running, running, minimum),
    oftenWith: await rankedApps(db, alongside, running),
    movedFrom: await rankedApps(db, from, from.length),
    movedTo: await rankedApps(db, to, to.length),
    stopReasons: stopReasons(reasons.map((row) => row.reason)),
    keepNotes,
    stopNotes,
    similar: similar.map((row) => row.app),
    viewer: between,
  };
}

export const catalogueRoutes = [
  on('listApps', 'visitor', async ({ db, me, query, header }) => {
    const { start, limit } = pageOf(query);
    const rows = await db.rows<{ app: AppRef; slug: string; images: string[] }>(
      `select app_ref(a) as app, a.slug, a.images from apps a
        where a.slug is not null and ($1::text is null or a.category = $1) and a.search like $2
        order by a.search_name, a.slug offset $3 limit $4`,
      [query.category ?? null, anywhere(fold(query.q?.trim() ?? '')), start, limit + 1],
    );
    // The one reply that is the same for every visitor.
    if (!me) header('Cache-Control', 'public, max-age=300');
    return {
      items: rows.slice(0, limit).map(({ app, slug, images }) => ({ ...app, slug, images })),
      nextCursor: rows.length > limit ? cursorAt(start + limit) : null,
    };
  }),

  on('getApp', 'visitor', ({ db, me, params }) => appPage(db, params.slug, me)),
];
