import { createHash } from 'node:crypto';
import { notAllowed } from '~/rules/problems';
import { token } from '~/rules/random';
import { type Db, first } from './db';
import { type Person, personColumns } from './people';

const LIFETIME_SECONDS = 30 * 24 * 60 * 60;

export interface Viewer {
  person: Person;
  csrf: string;
}

export const hashOf = (secret: string) => createHash('sha256').update(secret).digest();

const forwarded = (request: Request, name: string) =>
  request.headers.get(`X-Forwarded-${name}`)?.split(',')[0]?.trim();

const isSecure = (request: Request) => forwarded(request, 'Proto') === 'https';

/** With this prefix a browser takes the cookie from this very address alone, not from one beside it. */
const cookieName = (request: Request) => (isSecure(request) ? '__Host-hl_session' : 'hl_session');

function sessionToken(request: Request): string | null {
  const wanted = cookieName(request);
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const equals = part.indexOf('=');
    if (equals > 0 && part.slice(0, equals).trim() === wanted) return part.slice(equals + 1).trim() || null;
  }
  return null;
}

/** Whoever has one IPv6 address has billions beside it, so those count as one, by their first half. */
export function networkOf(address: string): string {
  const old = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (old || !address.includes(':')) return old ?? address;
  const [head = '', tail] = address.toLowerCase().split('::');
  const parts = (text: string) => (text ? text.split(':') : []);
  const [left, right] = [parts(head), parts(tail ?? '')];
  const zeros =
    tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0');
  return `${[...left, ...zeros, ...right].slice(0, 4).join(':')}::`;
}

/** Where the visitor is, as the site's own server saw it. Nothing else can reach this service. */
export const visitorAddress = (request: Request) => networkOf(forwarded(request, 'For') ?? 'unknown');

/** Which of the site's own addresses this visitor is using. The first is the usual one. */
export function siteFor(request: Request, origins: string[]): string {
  const host = forwarded(request, 'Host');
  const [usual = ''] = origins;
  return origins.find((one) => new URL(one).host === host) ?? usual;
}

/** Refuses a change sent from another site. */
export function checkSameOrigin(request: Request, origins: string[]): void {
  const site = request.headers.get('Sec-Fetch-Site');
  if (site !== null && site !== 'same-origin' && site !== 'none') throw notAllowed();
  const origin = request.headers.get('Origin');
  if (origin === null || origins.includes(origin)) return;
  warnOnce(origin, origins);
  throw notAllowed();
}

const warned = new Set<string>();

/** A wrong SITE_ORIGIN stops everybody from signing in, so the log says what to set. */
function warnOnce(origin: string, origins: string[]): void {
  if (warned.size >= 5 || warned.has(origin) || origin.length > 200) return;
  warned.add(origin);
  console.warn(
    `Refused a change sent from ${JSON.stringify(origin)}. If that is this site, add it to SITE_ORIGIN, which is now ${origins.join(',')}`,
  );
}

/**
 * Whoever is signed in. When something is about to change, their row is locked until it has: two
 * changes by one person then happen one after the other.
 */
export async function viewerOf(db: Db, request: Request, lock: boolean): Promise<Viewer | null> {
  const secret = sessionToken(request);
  if (!secret) return null;
  const row = await first<Person & { csrf: string }>(
    db,
    `select ${personColumns}, s.csrf from sessions s join people p on p.id = s.person_id
      where s.token_hash = $1 and s.expires_at > $2 ${lock ? 'for no key update of p' : ''}`,
    [hashOf(secret), new Date()],
  );
  if (!row) return null;
  // While this waited for its turn, the session may have been ended from another device.
  if (lock && !(await currentSession(db, request))) return null;
  const { csrf, ...person } = row;
  return { person, csrf };
}

const cookie = (request: Request, value: string, maxAge: number) =>
  `${cookieName(request)}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${isSecure(request) ? '; Secure' : ''}`;

/** Starts a session in place of any the browser had, and returns the header that sets the cookie. */
export async function startSession(db: Db, request: Request, personId: string, passkeyId: string | null) {
  await endSession(db, request);
  const secret = token();
  const csrf = token();
  await db.rows(
    'insert into sessions (token_hash, person_id, csrf, expires_at, passkey_id) values ($1, $2, $3, $4, $5)',
    [hashOf(secret), personId, csrf, new Date(Date.now() + LIFETIME_SECONDS * 1000), passkeyId],
  );
  return { csrf, setCookie: cookie(request, secret, LIFETIME_SECONDS) };
}

export interface CurrentSession {
  hash: Buffer;
  /** What it was started with, unless that was a link. */
  passkeyId: string | null;
}

export async function currentSession(db: Db, request: Request): Promise<CurrentSession | null> {
  const secret = sessionToken(request);
  if (!secret) return null;
  const hash = hashOf(secret);
  const row = await first<{ passkeyId: string | null }>(
    db,
    'select passkey_id as "passkeyId" from sessions where token_hash = $1',
    [hash],
  );
  return row ? { hash, ...row } : null;
}

/** Forgets the session and returns the header that clears the cookie. */
export async function endSession(db: Db, request: Request): Promise<string> {
  const secret = sessionToken(request);
  if (secret) await db.rows('delete from sessions where token_hash = $1', [hashOf(secret)]);
  return cookie(request, '', 0);
}
