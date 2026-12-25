import type pg from 'pg';
import { catalogue } from '~/rules/catalogue';
import { fold } from '~/rules/text';
import { type Db, transaction } from './db';

const files = import.meta.glob<string>('./migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Brings the database up to date. Safe to run on every start, and by two services at once. */
export async function migrate(pool: pg.Pool): Promise<void> {
  await transaction(pool, { readOnly: false }, async (db) => {
    // Changing a large table may take as long as it takes.
    await db.rows('set local statement_timeout = 0');
    await db.rows('select pg_advisory_xact_lock(724001)');
    await db.rows(
      'create table if not exists migrations (name text primary key, at timestamptz not null default now())',
    );
    const done = new Set(
      (await db.rows<{ name: string }>('select name from migrations')).map((one) => one.name),
    );
    for (const path of Object.keys(files).sort()) {
      const name = path.slice(path.lastIndexOf('/') + 1);
      if (done.has(name)) continue;
      await db.rows(files[path] ?? '');
      await db.rows('insert into migrations (name) values ($1)', [name]);
    }
    await fillCatalogue(db);
  });
}

/** Adds and updates the listed apps. One that has left the list stays, because racks may hold it. */
async function fillCatalogue(db: Db): Promise<void> {
  const rows = catalogue.map((app) => ({
    id: `app_${app.slug}`,
    slug: app.slug,
    name: app.name,
    summary: app.summary,
    category: app.category,
    cable: app.cable,
    caution: app.caution,
    description: app.description,
    official_url: app.officialUrl,
    images: app.images,
    similar_to: app.similar,
    search_name: fold(app.name),
    search: fold(`${app.name} ${app.summary}`),
  }));
  const columns = Object.keys(rows[0] ?? {});
  await db.rows(
    `insert into apps (${columns.join(', ')})
     select ${columns.join(', ')} from jsonb_populate_recordset(null::apps, $1::jsonb)
     on conflict (id) do update set ${columns.map((name) => `${name} = excluded.${name}`).join(', ')}`,
    [JSON.stringify(rows)],
  );
}
