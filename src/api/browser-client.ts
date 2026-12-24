import type { ApiClient } from './client';
import type { Session } from './contract/account';
import { OfflineError } from './errors';

let session: Pick<Session, 'csrfToken' | 'person'> | null = null;
let client: Promise<ApiClient> | undefined;

/** Called whenever the session is read. Changes are sent with its token. */
export function setRequestSession(next: Pick<Session, 'csrfToken' | 'person'>) {
  // A session read from a saved copy has no token. It must not replace a working one.
  if (!next.csrfToken && next.person?.handle === session?.person?.handle) return;
  session = next;
}

/**
 * Signing in again in another tab replaces the token. The new one is only used
 * when it belongs to the same person: nobody should act as someone else because
 * a different tab changed accounts.
 */
async function renewCsrfToken() {
  const { data } = await (await browserApi()).getSession();
  if (data.person?.handle !== session?.person?.handle) return null;
  session = data;
  return data.csrfToken;
}

/**
 * The client and the contract it checks against load on first use. A page
 * that arrives as finished HTML does not need them to become interactive.
 */
export function browserApi(): Promise<ApiClient> {
  client ??= import('./http-client').then(
    ({ createHttpClient }) =>
      createHttpClient({
        baseUrl: `${location.origin}/v1`,
        fetch: async (request) => {
          const response = await fetch(request);
          // Tells the unsaved-typing guard that what was sent is now kept.
          if (request.method !== 'GET' && response.ok) window.dispatchEvent(new Event('app:saved'));
          return response;
        },
        csrfToken: () => session?.csrfToken ?? null,
        renewCsrfToken,
      }),
    (cause: unknown) => {
      // Forgotten, so that trying again asks for the file again.
      client = undefined;
      throw navigator.onLine ? cause : new OfflineError('No connection.', { cause });
    },
  );
  return client;
}
