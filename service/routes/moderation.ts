import type { Report } from '~/api/contract/account';
import type { PersonRef } from '~/api/contract/racks';
import { notFound, taken } from '~/rules/problems';
import { cursorAt, pageOf } from '~/rules/paging';
import { token } from '~/rules/random';
import { screen } from '~/rules/screen';
import { searchText } from '../accounts';
import { type Db, first } from '../db';
import { type Person, personColumns, visiblePerson } from '../people';
import { touch } from '../rack-edits';
import { on } from '../router';

interface ReportRow extends Omit<Report, 'reportedAt'> {
  about: PersonRef;
  reportedAt: Date;
}

/** Never who sent it, and nothing of a rack its owner has since closed. */
const reportColumns = `r.id, person_ref(p) as about, r.app_name as "appName",
  case when p.visibility = 'private' then null
       when r.item_id is null then p.bio
       when s.id is not null then concat_ws(E'\\n\\n', nullif(s.note, ''), nullif(s.old_note, ''))
       else i.note end as text,
  r.reason, r.detail, r.reported_at as "reportedAt", r.status
  from reports r join people p on p.id = r.about
  left join rack_items i on i.id = r.item_id and i.person_id = r.about
  left join stopped_items s on s.old_id = r.item_id and s.person_id = r.about`;

const reportView = (row: ReportRow): Report => ({ ...row, reportedAt: row.reportedAt.toISOString() });

async function clearText(db: Db, person: Person, itemId: string | null, now: Date) {
  if (itemId === null) {
    await db.rows(`update people set bio = '', search = $2 where id = $1`, [
      person.id,
      searchText({ ...person, bio: '' }),
    ]);
  } else {
    const cleared = await first(
      db,
      // Taken out of the rack, an app keeps its note for undo and can have another, which is public.
      `with running as (update rack_items set note = '' where id = $1 and person_id = $2 returning id),
            stopped as (update stopped_items set note = '', old_note = ''
                         where old_id = $1 and person_id = $2 returning id)
       select id from running union all select id from stopped`,
      [itemId, person.id],
    );
    if (!cleared) throw taken('The app has left the homelab, and its note went with it.');
  }
  await touch(db, person.id, now);
}

export const moderationRoutes = [
  on('createReport', 'member', async ({ db, me, body, limiter, now }) => {
    const about = await visiblePerson(db, me, body.handle, body.key);
    const item = body.itemId
      ? await first<{ name: string }>(
          db,
          `select a.name from apps a where a.id in (
             select app_id from rack_items where id = $1 and person_id = $2
             union all select app_id from stopped_items where old_id = $1 and person_id = $2)`,
          [body.itemId, about.id],
        )
      : null;
    if (item === undefined) throw notFound();
    // The contract gives no way to accept a warning here, and a report may well
    // quote the address it is about, so only likely secrets are refused.
    screen([['detail', body.detail]], true);
    limiter.attempt('reports', me.id);
    await db.rows(
      `insert into reports (id, reporter, about, item_id, app_name, reason, detail, reported_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        `rep_${token(12)}`,
        me.id,
        about.id,
        body.itemId ?? null,
        item?.name ?? null,
        body.reason,
        body.detail ?? '',
        now,
      ],
    );
    return null;
  }),

  on('listReports', 'moderator', async ({ db, query }) => {
    const { start, limit } = pageOf(query);
    // Open ones first, then newest first.
    const rows = await db.rows<ReportRow>(
      `select ${reportColumns} order by r.status = 'open' desc, r.reported_at desc, r.id offset $1 limit $2`,
      [start, limit + 1],
    );
    return {
      items: rows.slice(0, limit).map(reportView),
      nextCursor: rows.length > limit ? cursorAt(start + limit) : null,
    };
  }),

  on('decideReport', 'moderator', async ({ db, me, params, body, now }) => {
    const report = await first<{ about: string; itemId: string | null; status: Report['status'] }>(
      db,
      'select about, item_id as "itemId", status from reports where id = $1 for update',
      [params.id],
    );
    const person =
      report &&
      (await first<Person>(db, `select ${personColumns} from people p where p.id = $1 for no key update`, [
        report.about,
      ]));
    if (!person) throw notFound();
    if (report.status !== 'open') throw taken('Someone has already decided this one.');
    if (body.action === 'clear-note') await clearText(db, person, report.itemId, now);
    if (body.action === 'hide-rack') {
      // The owner's answer has changed, so its version must, or a saved copy would stand.
      // Not the date: they changed nothing.
      await db.rows(
        'update people set hidden_at = coalesce(hidden_at, $2), version = version + 1 where id = $1',
        [person.id, now],
      );
    }
    const status = body.action === 'dismiss' ? 'dismissed' : 'actioned';
    await db.rows(
      'update reports set status = $2, action = $3, decided_by = $4, decided_at = $5 where id = $1',
      [params.id, status, body.action, me.id, now],
    );
    const decided = await first<ReportRow>(db, `select ${reportColumns} where r.id = $1`, [params.id]);
    if (!decided) throw notFound();
    return reportView(decided);
  }),
];
