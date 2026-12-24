import type { ApiClient } from './client';

let csrfToken: string | null = null;
let client: Promise<ApiClient> | undefined;

/** Called whenever the session is read, because the token belongs to the session. */
export function setCsrfToken(token: string) {
  csrfToken = token;
}

/**
 * The client and the contract it checks against load on first use. A page
 * that arrives as finished HTML does not need them to become interactive.
 */
export function browserApi(): Promise<ApiClient> {
  client ??= import('./http-client').then(({ createHttpClient }) =>
    createHttpClient({
      baseUrl: `${location.origin}/v1`,
      fetch: (request) => fetch(request),
      csrfToken: () => csrfToken,
    }),
  );
  return client;
}
