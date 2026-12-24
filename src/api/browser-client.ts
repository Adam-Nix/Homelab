import type { ApiClient } from './client';
import type { Session } from './contract/account';
import { OfflineError } from './errors';
import type * as ClientFile from './http-client';

let session: Pick<Session, 'csrfToken' | 'person'> | null = null;
let client: Promise<ApiClient> | undefined;
/** Whose each token was, so that a refused change is only retried as the same person. */
const owners = new Map<string, string | undefined>();

/** Called whenever the session is read. Changes are sent with its token. */
export function setRequestSession(next: Pick<Session, 'csrfToken' | 'person'>) {
  // A session read from a saved copy has no token. It must not replace a working one.
  if (!next.csrfToken && next.person?.handle === session?.person?.handle) return;
  session = next;
  owners.set(next.csrfToken, next.person?.handle);
}

/**
 * Signing in again in another tab replaces the token. The new one is only used
 * when it belongs to the same person: nobody should act as someone else because
 * a different tab changed accounts.
 */
async function renewCsrfToken(sent: string) {
  const sender = owners.get(sent);
  const { data } = await (await browserApi()).getSession();
  if (data.person?.handle !== sender) return null;
  setRequestSession(data);
  return data.csrfToken;
}

let brought: typeof ClientFile | undefined;

/**
 * For pages that change things: they bring the file along, so it cannot be lost on its own.
 * Safari does not ask again for a file it lost with the connection until the page is reloaded.
 */
export const bringClient = (file: typeof ClientFile) => void (brought = file);

const loadClient = async () => brought ?? import('./http-client');

/** A connection that has only just come back can still lose a request, so once is not enough. */
async function loadClientTwice() {
  try {
    return await loadClient();
  } catch (error) {
    if (!navigator.onLine) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return loadClient();
  }
}

/**
 * The client and the contract it checks against load on first use. A page
 * that arrives as finished HTML does not need them to become interactive.
 */
export function browserApi(): Promise<ApiClient> {
  client ??= loadClientTwice().then(
    ({ createHttpClient }) =>
      createHttpClient({
        baseUrl: `${location.origin}/v1`,
        fetch: (request) => fetch(request),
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

/**
 * A client that only ever sends the given token. Work that outlives a page view
 * uses it, so that it cannot carry on as whoever signs in next.
 */
export async function pinnedApi(csrfToken: string): Promise<ApiClient> {
  const { createHttpClient } = await loadClientTwice();
  return createHttpClient({
    baseUrl: `${location.origin}/v1`,
    fetch: (request) => fetch(request),
    csrfToken: () => csrfToken,
  });
}
