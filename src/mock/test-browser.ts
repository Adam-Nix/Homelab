/** For tests: the real HTTP client talking to a service, with a small cookie jar. */
import type { ApiClient } from '~/api/client';
import { createHttpClient } from '~/api/http-client';
import { answerFromMock } from './service.server';

export const ORIGIN = 'http://rack.test';

export interface ServiceUnderTest {
  answer: (request: Request) => Promise<Response>;
  /** The path of the last sign-in link sent to this address, if any. */
  linkFor: (email: string) => Promise<string | null>;
}

export function browserFor({ answer, linkFor }: ServiceUnderTest, extraHeaders: Record<string, string> = {}) {
  const cookies = new Map<string, string>();
  let csrf = '';
  const replies: Response[] = [];

  async function send(request: Request): Promise<Response> {
    if (cookies.size > 0) {
      request.headers.set('Cookie', [...cookies].map(([name, value]) => `${name}=${value}`).join('; '));
    }
    const response = await answer(request);
    for (const header of response.headers.getSetCookie()) {
      const [pair = ''] = header.split(';');
      const [name = '', value = ''] = pair.split('=');
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    replies.push(response.clone());
    return response;
  }

  const api: ApiClient = createHttpClient({
    baseUrl: `${ORIGIN}/v1`,
    fetch: send,
    headers: extraHeaders,
    csrfToken: () => csrf,
  });

  const raw = (path: string, init?: RequestInit) => send(new Request(`${ORIGIN}${path}`, init));

  async function refreshSession() {
    const { data } = await api.getSession();
    csrf = data.csrfToken;
    return data;
  }

  async function outbox(email: string) {
    const link = await linkFor(email);
    return link === null ? null : new URL(link, ORIGIN).searchParams.get('token');
  }

  /** Signs in, or signs up when a handle is given, through the e-mail link. */
  async function signIn(email: string, signUp?: { handle: string; inviteCode?: string }, next?: string) {
    await api.sendEmailLink({
      body: {
        email,
        ...(signUp ? { signUp: { displayName: `Person ${signUp.handle}`, ...signUp } } : {}),
        ...(next === undefined ? {} : { next }),
      },
    });
    const token = await outbox(email);
    if (!token) throw new Error('No link was sent.');
    const { data } = await api.openEmailLink({ body: { token } });
    csrf = data.session.csrfToken;
    return data;
  }

  const join = (handle: string) => signIn(`${handle}@new.test`, { handle });
  const seeded = (handle: string) => signIn(`${handle}@example.test`);
  const etag = async () => (await api.getMyRack()).etag ?? '';
  /** Adds a catalogue app with a fresh ETag. */
  const add = async (slug: string, extra: { note?: string; creditedTo?: string } = {}) =>
    api.addItem({ body: { appId: `app_${slug}`, ...extra }, ifMatch: await etag() });

  return {
    api,
    raw,
    cookies,
    replies,
    signIn,
    join,
    seeded,
    etag,
    add,
    outbox,
    refreshSession,
    setCsrf: (token: string) => (csrf = token),
  };
}

export const mock: ServiceUnderTest = {
  answer: answerFromMock,
  async linkFor(email) {
    const address = `${ORIGIN}/v1/mock/outbox?email=${encodeURIComponent(email)}`;
    return ((await (await answerFromMock(new Request(address))).json()) as { link: string | null }).link;
  },
};

export const browser = (extraHeaders?: Record<string, string>) => browserFor(mock, extraHeaders);
