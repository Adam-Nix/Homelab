import type { Pool } from 'pg';
import { buildSeed } from '~/mock/build-seed';
import type { PersonRecord } from '~/mock/records';
import { searchText } from '../accounts';
import { type Db, transaction } from '../db';
import { countRacks } from '../figures';

/** Fills one table from objects whose names are its columns. */
async function fill(db: Db, table: string, rows: object[]): Promise<void> {
  if (rows.length === 0) return;
  const columns = Object.keys(rows[0] ?? {}).join(', ');
  await db.rows(
    `insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb)`,
    [JSON.stringify(rows)],
  );
}

/** Empties the database but for the catalogue. For tests: there is no way to undo it. */
export async function empty(pool: Pool): Promise<void> {
  // Not `truncate`, which would take the apps as well, because some of those belong to somebody.
  await pool.query('delete from people');
  await pool.query('truncate retired_handles, email_links, passkey_challenges, jobs');
}

/** The made-up people of the sample service, in a real database. Never part of what is released. */
export async function loadSample(pool: Pool, now = Date.now()): Promise<void> {
  const { people, reports } = buildSeed(now);
  const all = [...people.values()];
  const idOf = (handle: string) => people.get(handle)?.id ?? null;
  const each = <T extends object>(rows: (person: PersonRecord) => T[]) => all.flatMap(rows);

  await transaction(pool, { readOnly: false }, async (db) => {
    await fill(
      db,
      'people',
      all.map((person) => ({
        id: person.id,
        handle: person.handle,
        display_name: person.displayName,
        bio: person.bio,
        search: searchText(person),
        email: person.email,
        moderator: person.moderator,
        sample: true,
        notify: person.settings,
        invite_code: person.invite.code,
        invites_used: person.invite.joined,
        was_invited: person.invitedBy !== null,
        joined_at: person.joinedAt,
        visibility: person.rack.visibility,
        finish: person.rack.finish,
        hardware: person.rack.hardware,
        link_key: person.rack.linkKey,
        version: person.rack.version,
        updated_at: person.rack.updatedAt,
      })),
    );
    await fill(
      db,
      'rack_items',
      each((person) =>
        person.rack.items.map((item, position) => ({
          id: item.id,
          person_id: person.id,
          app_id: item.app.id,
          position,
          note: item.note,
          credited_to: item.creditedTo && idOf(item.creditedTo),
          added_at: item.addedAt,
          host_id: item.hostId ?? null,
        })),
      ),
    );
    await fill(
      db,
      'stopped_items',
      each((person) =>
        person.rack.stopped.map((stopped) => ({
          id: stopped.id,
          person_id: person.id,
          app_id: stopped.app.id,
          reason: stopped.reason,
          note: stopped.note,
          moved_to: stopped.movedToAppId,
          stopped_at: stopped.stoppedAt,
          old_id: stopped.was.item.id,
          old_index: stopped.was.index,
          old_note: stopped.was.item.note,
          old_added_at: stopped.was.item.addedAt,
          old_host_id: stopped.was.item.hostId ?? null,
        })),
      ),
    );
    await fill(
      db,
      'wants',
      each((person) =>
        person.wants.map((want) => ({
          id: want.id,
          person_id: person.id,
          app_id: want.appId,
          seen_with: want.from && idOf(want.from),
          saved_at: want.savedAt,
        })),
      ),
    );
    await fill(
      db,
      'follows_people',
      each((person) =>
        person.followsPeople.map((handle) => ({ follower: person.id, followed: idOf(handle) })),
      ),
    );
    await fill(
      db,
      'follows_apps',
      each((person) => person.followsApps.map((app_id) => ({ person_id: person.id, app_id }))),
    );
    await fill(
      db,
      'notifications',
      each((person) =>
        person.notifications.flatMap((entry) =>
          // Newest first in the sample, and one millisecond apart here to keep that order.
          entry.fromHandles.map((handle, back) => ({
            id: `${entry.id}_${back}`,
            person_id: person.id,
            kind: entry.kind,
            actor_id: idOf(handle),
            app_id: entry.appId,
            at: new Date(Date.parse(entry.at) - back).toISOString(),
            read: entry.read,
          })),
        ),
      ),
    );
    await fill(
      db,
      'reports',
      reports.map((report) => ({
        id: report.id,
        about: idOf(report.aboutHandle),
        item_id: report.itemId,
        app_name: report.appName,
        reason: report.reason,
        detail: report.detail,
        status: report.status,
        reported_at: report.reportedAt,
      })),
    );
  });
  await countRacks(pool);
}
