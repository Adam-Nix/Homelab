/** For whoever runs the server: what no page on the site can do. */
import { type Config, readConfig } from './config';
import { signOutElsewhere } from './accounts';
import { type Db, first, transaction } from './db';
import { FIFTEEN_MINUTES, type Link, makeLink } from './email-links';
import { createPool } from './start';

const help = `Use one of these:

  link <e-mail address>   Make a sign-in link by hand, for when no mail server is set.
                          To join, sign up on the site first and then run this.
  moderator <handle>      Let someone work through the reports.
  member <handle>         Take that away again.
  sign-out <handle>       End every session they have, and remove their passkeys and devices.
                          For an account somebody else has got into.
  unhide <handle>         Show a homelab that a moderator has hidden.
`;

async function link(db: Db, { origins }: Config, address: string): Promise<string> {
  const email = address.toLowerCase();
  const known = await first<{ handle: string }>(db, 'select handle from people where email = $1', [email]);
  // Somebody joining filled in the form a moment ago. What they chose is kept with the link that was
  // never sent, so this makes another for the same thing.
  const waiting = await first<Link>(
    db,
    `select email, sign_up as "signUp", next from email_links where email = $1 and expires_at > $2
      order by expires_at desc limit 1`,
    [email, new Date()],
  );
  if (!known && !waiting) {
    return `Nobody with that address has an account, or has filled in the sign-up form in the last fifteen minutes.\nThe sign-in form is not enough. Fill this one in first, then run this again:\n\n${origins.map((origin) => `  ${origin}/sign-up`).join('\n')}\n`;
  }
  const path = await makeLink(
    db,
    waiting ?? { email, signUp: null, next: '/my-homelab' },
    new Date(Date.now() + FIFTEEN_MINUTES),
  );
  const links = origins.map((origin) => `  ${origin}${path}`).join('\n');
  // Named, because anyone can have typed this address into the form since.
  const handle = known?.handle ?? waiting?.signUp?.handle;
  return `Open this within fifteen minutes. It works once, and signs in whoever opens it as @${handle}:\n\n${links}\n`;
}

async function change(db: Db, set: string, handle: string, done: string): Promise<string> {
  const found = await first(db, `update people set ${set} where handle = $1 returning id`, [
    handle.replace(/^@/, '').toLowerCase(),
  ]);
  return found ? done : 'Nobody has that handle.';
}

async function signOut(db: Db, handle: string): Promise<string> {
  const found = await first<{ id: string; email: string | null }>(
    db,
    'select id, email from people where handle = $1',
    [handle.replace(/^@/, '').toLowerCase()],
  );
  if (!found) return 'Nobody has that handle.';
  await db.rows('delete from push_subscriptions where person_id = $1', [found.id]);
  await signOutElsewhere(db, found);
  if (!found.email) return 'They are signed out everywhere. Only the passkey they joined with still works.';
  return 'They are signed out everywhere and their passkeys are gone. They can get in with a link to their e-mail address.';
}

export async function admin(db: Db, config: Config, [command, who]: string[]): Promise<string> {
  if (!who) return help;
  switch (command) {
    case 'link':
      return link(db, config, who);
    case 'moderator':
      return change(db, 'moderator = true', who, 'They are a moderator now.');
    case 'member':
      return change(db, 'moderator = false', who, 'They are no longer a moderator.');
    case 'sign-out':
      return signOut(db, who);
    case 'unhide':
      return change(db, 'hidden_at = null, version = version + 1', who, 'Their homelab can be seen again.');
    default:
      return help;
  }
}

export async function main(args: string[]): Promise<void> {
  const config = readConfig(process.env);
  const pool = createPool(config.databaseUrl);
  try {
    console.log(await transaction(pool, { readOnly: false }, (db) => admin(db, config, args)));
  } finally {
    await pool.end();
  }
}
