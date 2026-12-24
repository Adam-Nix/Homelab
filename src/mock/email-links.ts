import { token } from './prng';
import { store, type EmailToken } from './store';

const FIFTEEN_MINUTES = 15 * 60_000;

/** A path on this site, or the person's rack. Never another site. */
export function safeNext(next: string | undefined): string {
  const fine =
    next !== undefined &&
    next.startsWith('/') &&
    next[1] !== '/' &&
    next[1] !== '\\' &&
    !/\p{Cc}/u.test(next);
  return fine ? next : '/my-rack';
}

/**
 * Stands in for sending an e-mail: the link goes to an outbox that only the
 * mock has. With nobody to send it to, nothing is kept.
 */
export function sendLink(email: string, message: Omit<EmailToken, 'email' | 'expiresAt'> | null): number {
  const { emailTokens, outbox } = store();
  const expiresAt = Date.now() + FIFTEEN_MINUTES;
  outbox.delete(email);
  if (message) {
    const secret = token();
    emailTokens.set(secret, { ...message, email, expiresAt });
    outbox.set(email, { link: `/auth/email?token=${secret}`, expiresAt });
  }
  return expiresAt;
}

export function outboxLink(email: string): string | null {
  const entry = store().outbox.get(email.toLowerCase());
  return entry && entry.expiresAt > Date.now() ? entry.link : null;
}

/** A link works once. */
export function takeToken(secret: string): EmailToken | null {
  const { emailTokens, outbox } = store();
  const found = emailTokens.get(secret);
  emailTokens.delete(secret);
  if (!found || found.expiresAt <= Date.now()) return null;
  if (outbox.get(found.email)?.link.endsWith(secret)) outbox.delete(found.email);
  return found;
}
