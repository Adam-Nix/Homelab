import type { ApiClient } from './client';
import { answer } from './gateway.server';
import { createHttpClient } from './http-client';

/**
 * Who is asking, as `server/index.ts` worked it out: it has replaced whatever the visitor sent,
 * and the pass-through sends these same headers on. Without them the real service would take
 * every page drawn here to come from this server, and count all visitors as one.
 */
function forwarded(request: Request): Record<string, string> {
  const names = ['X-Forwarded-For', 'X-Forwarded-Host', 'X-Forwarded-Proto'];
  return Object.fromEntries(
    names.flatMap((name) => {
      const value = request.headers.get(name);
      return value === null ? [] : [[name, value]];
    }),
  );
}

/** A client that acts for whoever sent this page request. It only reads. */
export function apiFor(request: Request): ApiClient {
  const cookie = request.headers.get('Cookie');
  return createHttpClient({
    baseUrl: `${new URL(request.url).origin}/v1`,
    fetch: answer,
    headers: { ...forwarded(request), ...(cookie ? { Cookie: cookie } : {}) },
    csrfToken: () => null,
  });
}

/** A client with no cookies, for images and badges anyone can request. */
export function anonymousApi(request: Request): ApiClient {
  return createHttpClient({
    baseUrl: `${new URL(request.url).origin}/v1`,
    fetch: answer,
    headers: forwarded(request),
    csrfToken: () => null,
  });
}
