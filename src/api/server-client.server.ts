import type { ApiClient } from './client';
import { answer } from './gateway.server';
import { createHttpClient } from './http-client';

/** A client that acts for whoever sent this page request. It only reads. */
export function apiFor(request: Request): ApiClient {
  const cookie = request.headers.get('Cookie');
  return createHttpClient({
    baseUrl: `${new URL(request.url).origin}/v1`,
    fetch: answer,
    headers: cookie ? { Cookie: cookie } : {},
    csrfToken: () => null,
  });
}

/** A client with no cookies, for images and badges anyone can request. */
export function anonymousApi(request: Request): ApiClient {
  return createHttpClient({
    baseUrl: `${new URL(request.url).origin}/v1`,
    fetch: answer,
    csrfToken: () => null,
  });
}
