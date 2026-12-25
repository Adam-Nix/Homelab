import type { Pool } from 'pg';
import type { Roundup } from '~/api/contract/account';
import { appConfig } from '~/app.config';
import { type Db, direct, first, transaction } from './db';
import { countRacks } from './figures';
import type { Limits } from './limits';
import { MailServerAway, type Mailer } from './mail';
import { type Person, personColumns } from './people';
import { lastWeek, roundupFor } from './roundup';
import { describe } from './router';

const DAY = 86_400_000;
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/** Does the work unless it was done for this time already. Noted afterwards, so that a stop half-way repeats it. */
async function once(db: Db, name: string, doneFor: string, work: () => Promise<void>): Promise<void> {
  if (await first(db, 'select 1 from jobs where name = $1 and done_for = $2', [name, doneFor])) return;
  await work();
  await db.rows(
    `insert into jobs (name, done_for) values ($1, $2)
     on conflict (name) do update set done_for = excluded.done_for`,
    [name, doneFor],
  );
}

/** Removes what has run out, and what the privacy page says is not kept. */
export async function clean(pool: Pool, now: Date): Promise<void> {
  const db = direct(pool);
  await db.rows('delete from sessions where expires_at <= $1', [now]);
  await db.rows('delete from email_links where expires_at <= $1', [now]);
  await db.rows('delete from passkey_challenges where expires_at <= $1', [now]);
  await db.rows('delete from replies where created_at <= $1', [new Date(now.getTime() - DAY)]);
  await db.rows(`update reports set detail = '' where detail <> '' and decided_at <= $1`, [
    new Date(now.getTime() - 90 * DAY),
  ]);
  // Apps somebody typed in and then removed every trace of.
  await db.rows(
    `delete from apps a where a.slug is null
       and not exists (select 1 from rack_items where app_id = a.id)
       and not exists (select 1 from stopped_items where app_id = a.id or moved_to = a.id)
       and not exists (select 1 from wants where app_id = a.id)
       and not exists (select 1 from notifications where app_id = a.id)`,
  );
}

const names = (items: { app: { name: string }; racks: number }[], basis: number) =>
  items.map(({ app, racks }) => `  ${app.name} (${racks} of ${basis})`);

/** The roundup in plain text, or null when the week held nothing to tell. */
export function roundupText(roundup: Roundup, site: string): string | null {
  const parts: string[] = [];
  const { added, leaving, people } = roundup;
  if (people.length > 0) {
    const lines = people.map(({ person, changes }) => {
      const what = changes.map(({ kind, app }) =>
        kind === 'hardware'
          ? 'changed their hardware'
          : `${kind === 'added' ? 'added' : 'stopped using'} ${app?.name}`,
      );
      return `  ${person.displayName} (@${person.handle}): ${what.join(', ')}`;
    });
    parts.push(['People you follow', ...lines].join('\n'));
  }
  if (added.status === 'ok' && added.items.length > 0) {
    parts.push(['What setups like yours added', ...names(added.items, added.basis)].join('\n'));
  }
  if (leaving.status === 'ok' && leaving.items.length > 0) {
    parts.push(['What setups like yours stopped using', ...names(leaving.items, leaving.basis)].join('\n'));
  }
  if (parts.length === 0) return null;
  parts.push(`Read it on the site: ${site}/roundup`);
  parts.push(`You asked for this e-mail in your settings. Turn it off there: ${site}/settings`);
  return parts.join('\n\n');
}

/**
 * Monday from six in the morning, by the clock of the machine or its TZ setting, for a day. The week
 * itself ends at midnight UTC, which in the far east is later than six.
 */
export function roundupIsDue(now: Date): boolean {
  const { until } = lastWeek(now);
  const six = new Date(until.getUTCFullYear(), until.getUTCMonth(), until.getUTCDate(), 6);
  const start = Math.max(six.getTime(), until.getTime());
  return now.getTime() >= start && now.getTime() < start + DAY;
}

/** Sends last week's roundup to everyone who asked for it and has not had it. Safe to stop and repeat. */
export async function sendRoundups(pool: Pool, mailer: Mailer, site: string, now: Date): Promise<void> {
  const week = dayOf(lastWeek(now).from);
  for (;;) {
    // Marked first and by itself. After a fault, one missed e-mail is better than the same one every minute.
    const person = await transaction(pool, { readOnly: false }, (db) =>
      first<Person>(
        db,
        `with next as (
           select id from people
            where email is not null and (notify ->> 'weeklyRoundupEmail')::boolean
              and roundup_week is distinct from $1::date
            order by id limit 1 for no key update skip locked),
         marked as (update people set roundup_week = $1::date where id in (select id from next))
         select ${personColumns} from people p where p.id in (select id from next)`,
        [week],
      ),
    );
    if (!person) return;
    try {
      const roundup = await transaction(pool, { readOnly: true }, (db) => roundupFor(db, person, now));
      const text = roundupText(roundup, site);
      if (!person.email || !text) continue;
      await mailer.send({ to: person.email, subject: `Your week on ${appConfig.name}`, text });
    } catch (error) {
      console.error('A roundup was not sent:', describe(error));
      if (error instanceof MailServerAway) {
        // Everyone else would miss theirs too. This one and the rest are tried again in a minute.
        await direct(pool).rows('update people set roundup_week = null where id = $1', [person.id]);
        return;
      }
    }
  }
}

interface Parts {
  pool: Pool;
  mailer: Mailer;
  limiter: Limits;
  site: string;
}

/** Whatever is due now. Called every minute, and at the start. */
export async function runJobs({ pool, mailer, limiter, site }: Parts, now = new Date()): Promise<void> {
  const db = direct(pool);
  await once(db, 'clean', now.toISOString().slice(0, 13), async () => {
    limiter.sweep();
    await clean(pool, now);
  });
  await once(db, 'count', dayOf(now), () => countRacks(pool));
  if (mailer.ready && roundupIsDue(now)) await sendRoundups(pool, mailer, site, now);
}
