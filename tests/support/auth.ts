import { type APIRequestContext, type BrowserContext, type Cookie, request } from '@playwright/test';
import { baseURL } from './base-url';
import type { Handle } from './people';

const sessions = new Map<Handle, Cookie[]>();
const headers = { origin: baseURL };

async function stillSignedIn(cookies: Cookie[]) {
  const api = await request.newContext({ baseURL, storageState: { cookies, origins: [] } });
  const session = (await (await api.get('/v1/session')).json()) as { person: unknown };
  await api.dispose();
  return session.person !== null;
}

/** One pass through the real e-mail link flow. False when another worker's link replaced ours. */
async function useLink(api: APIRequestContext, handle: Handle) {
  const email = `${handle}@example.test`;
  await api.post('/v1/auth/email-links', { data: { email }, headers });
  const outbox = await api.get(`/v1/mock/outbox?email=${encodeURIComponent(email)}`);
  const { link } = (await outbox.json()) as { link: string | null };
  if (!link) return false;
  const token = new URL(link, baseURL).searchParams.get('token');
  const used = await api.post('/v1/auth/email-links/use', { data: { token }, headers });
  return used.ok();
}

async function freshSession(handle: Handle) {
  // Its own cookie jar, so signing in again never needs the old session's token.
  const api = await request.newContext({ baseURL });
  try {
    for (let tries = 0; tries < 3; tries += 1) {
      if (await useLink(api, handle)) return (await api.storageState()).cookies;
    }
    throw new Error(`Could not sign in as ${handle}`);
  } finally {
    await api.dispose();
  }
}

/**
 * Signs the browser context in as a sample person. `fresh` starts a new session
 * even when this worker already has one, as signing in from another tab would.
 */
export async function signIn(context: BrowserContext, handle: Handle, { fresh = false } = {}) {
  let cookies = fresh ? undefined : sessions.get(handle);
  if (!cookies || !(await stillSignedIn(cookies))) {
    cookies = await freshSession(handle);
    if (!fresh) sessions.set(handle, cookies);
  }
  await context.addCookies(cookies);
}
