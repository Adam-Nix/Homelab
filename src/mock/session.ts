import { notAllowed } from '~/rules/problems';
import { token } from '~/rules/random';
import type { PersonRecord } from './records';
import { store } from './store';

const LIFETIME_SECONDS = 30 * 24 * 60 * 60;

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const equals = part.indexOf('=');
    if (equals > 0 && part.slice(0, equals).trim() === name) return part.slice(equals + 1).trim();
  }
  return null;
}

const forwarded = (request: Request, name: string) => request.headers.get(name)?.split(',')[0]?.trim();

/** The address the person's browser used, as far as a server behind a proxy can tell. */
export function publicOrigin(request: Request): { protocol: string; host: string } {
  const url = new URL(request.url);
  const proto = forwarded(request, 'X-Forwarded-Proto');
  return {
    protocol: proto ? `${proto}:` : url.protocol,
    host: forwarded(request, 'X-Forwarded-Host') ?? request.headers.get('Host') ?? url.host,
  };
}

/** Refuses a change sent from another site. */
export function checkSameOrigin(request: Request): void {
  const site = request.headers.get('Sec-Fetch-Site');
  if (site !== null && site !== 'same-origin' && site !== 'none') throw notAllowed();
  const origin = request.headers.get('Origin');
  if (origin === null) return;
  if (!URL.canParse(origin) || new URL(origin).host !== publicOrigin(request).host) throw notAllowed();
}

export interface Viewer {
  person: PersonRecord;
  csrf: string;
  sessionId: string;
}

/** The same names as the real service uses. */
const cookieName = (request: Request) =>
  publicOrigin(request).protocol === 'https:' ? '__Host-hl_session' : 'hl_session';

export function viewerOf(request: Request): Viewer | null {
  const sessionId = readCookie(request, cookieName(request));
  if (!sessionId) return null;
  const { sessions, people } = store();
  const session = sessions.get(sessionId);
  const person = session && session.expiresAt > Date.now() ? people.get(session.handle) : undefined;
  return session && person ? { person, csrf: session.csrf, sessionId } : null;
}

const cookie = (request: Request, value: string, maxAge: number) =>
  `${cookieName(request)}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${
    publicOrigin(request).protocol === 'https:' ? '; Secure' : ''
  }`;

export function startSession(request: Request, handle: string, passkeyId: string | null) {
  const { sessions } = store();
  const old = readCookie(request, cookieName(request));
  if (old) sessions.delete(old);
  const sessionId = token();
  const csrf = token();
  sessions.set(sessionId, { handle, csrf, passkeyId, expiresAt: Date.now() + LIFETIME_SECONDS * 1000 });
  return { csrf, setCookie: cookie(request, sessionId, LIFETIME_SECONDS) };
}

/** Forgets the session and returns the header that clears the cookie. */
export function endSession(request: Request): string {
  const old = readCookie(request, cookieName(request));
  if (old) store().sessions.delete(old);
  return cookie(request, '', 0);
}
