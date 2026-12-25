import type { Pool } from 'pg';
import type { Roundup } from '~/api/contract/account';
import { appConfig } from '~/app.config';
import { type Db, direct, first, transaction } from './db';
import { countRacks } from './figures';
import type { Limits } from './limits';
import type { Mailer } from './mail';
import { type Person, personColumns } from './people';
import { lastWeek, roundupFor } from './roundup';
import { describe } from './router';

const DAY = 86_400_000;
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/** True for the first to ask about this job and this time. A restart does not make it happen again. */
async function claim(db: Db, name: string, doneFor: string): Promise<boolean> {
  const mine = await first(
    db,
    `insert into jobs (name, done_for) values ($1, $2)
     on conflict (name) do update set done_for = excluded.done_for where jobs.done_for <> excluded.done_for
     returning name`,
    [name, doneFor],
  );
  return mine !== undefined;
}

/** Does the work unless it was done for this time already. One that fails is tried again. */
async function once(db: Db, name: string, doneFor: string, work: () => Promise<void>): Promise<void> {
  if (!(await claim(db, name, doneFor))) return;
  try {
    await work();
  } catch (error) {
    await db.rows(`update jobs set done_for = '' where name = $1`, [name]);
    throw error;
  }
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

/** Sends last week's roundup to everyone who asked for it and has not had it. */
export async function sendRoundups(pool: Pool, mailer: Mailer, site: string, now: Date): Promise<void> {
  const week = dayOf(lastWeek(now).from);
  for (;;) {
    // Marked first: after a fault in between, one missed e-mail is better than the same one twice.
    const next = await transaction(pool, { readOnly: false }, async (db) => {
      const person = await first<Person>(
        db,
        `select ${personColumns} from people p
          where p.email is not null and (p.notify ->> 'weeklyRoundupEmail')::boolean
            and p.roundup_week is distinct from $1::date
          order by p.id limit 1 for no key update skip locked`,
        [week],
      );
      if (!person) return null;
      await db.rows('update people set roundup_week = $2::date where id = $1', [person.id, week]);
      return { email: person.email, text: roundupText(await roundupFor(db, person, now), site) };
    });
    if (!next) return;
    if (!next.email || !next.text) continue;
    await mailer
      .send({ to: next.email, subject: `Your week on ${appConfig.name}`, text: next.text })
      .catch((error: unknown) => console.error('A roundup was not sent:', describe(error)));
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
  // Monday from six in the morning, by the clock of the machine or its TZ setting.
  if (mailer.ready && now.getDay() === 1 && now.getHours() >= 6) {
    await once(db, 'roundup', dayOf(now), () => sendRoundups(pool, mailer, site, now));
  }
}
