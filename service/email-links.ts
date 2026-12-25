import { invalidField } from '~/rules/problems';
import { token } from '~/rules/random';
import { appConfig } from '~/app.config';
import type { SignUp } from './accounts';
import { type Db, first } from './db';
import { hashOf } from './session';

export const FIFTEEN_MINUTES = 15 * 60_000;

export interface Link {
  email: string;
  signUp: SignUp | null;
  next: string;
}

/** Makes a link that works once and returns its path. Only a hash of it is kept. */
export async function makeLink(db: Db, { email, signUp, next }: Link, expiresAt: Date): Promise<string> {
  const secret = token();
  await db.rows(
    'insert into email_links (token_hash, email, sign_up, next, expires_at) values ($1, $2, $3, $4, $5)',
    [hashOf(secret), email, signUp, next, expiresAt],
  );
  return `/auth/email?token=${secret}`;
}

/** What the link was for. It is used up, and so is every other one sent to that address. */
export async function takeLink(db: Db, secret: string): Promise<Link> {
  const found = await first<Link>(
    db,
    `delete from email_links where token_hash = $1 and expires_at > $2
     returning email, sign_up as "signUp", next`,
    [hashOf(secret), new Date()],
  );
  if (!found) throw linkRefused();
  await db.rows('delete from email_links where email = $1', [found.email]);
  return found;
}

export const linkRefused = () =>
  invalidField('token', 'This link has been used or has run out. Ask for a new one.');

export const linkMessage = (address: string, isNew: boolean) => ({
  subject: isNew ? `Finish joining ${appConfig.name}` : `Sign in to ${appConfig.name}`,
  text: [
    isNew ? `Open this to finish joining ${appConfig.name}:` : `Open this to sign in to ${appConfig.name}:`,
    address,
    'It works once, for fifteen minutes.',
    'If you didn’t ask for it, you can ignore this message. Nobody can sign in without the link.',
  ].join('\n\n'),
});
