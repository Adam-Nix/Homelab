// @vitest-environment node
import { ApiError, MalformedResponseError, OfflineError } from './errors';
import { createHttpClient } from './http-client';

const session = { person: null, role: 'visitor', csrfToken: 't', unreadNotifications: 0 };
const problem = { type: '/problems/not-found', title: 'There is nothing here.', status: 404 };

type Options = Parameters<typeof createHttpClient>[0];

function client(replies: (Response | Error)[], options: Partial<Options> = {}) {
  const sent: Request[] = [];
  const api = createHttpClient({
    baseUrl: 'http://site.test/v1',
    fetch: (request) => {
      sent.push(request);
      const next = replies.shift() ?? Response.json(session);
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
    },
    csrfToken: () => 'old',
    ...options,
  });
  return { api, sent };
}

const refused = () => Response.json({ ...problem, status: 403 }, { status: 403 });
const report = { body: { handle: 'ada', reason: 'spam' as const } };
const empty = () => new Response(null, { status: 204 });

describe('what is sent', () => {
  it('fills the path, leaves out empty query values and reads the tags on the reply', async () => {
    const reply = Response.json(session, { headers: { ETag: '"3"', 'X-Saved-At': '2026-01-01T00:00:00Z' } });
    const { api, sent } = client([reply, Response.json({ items: [], nextCursor: null })]);
    const result = await api.getSession();
    expect(result).toEqual({ data: session, etag: '"3"', savedAt: '2026-01-01T00:00:00Z' });
    await api.exploreRacks({ query: { q: '', app: 'immich', cursor: undefined } }).catch(() => undefined);
    expect(sent[1]?.url).toBe('http://site.test/v1/racks?app=immich');
  });

  it('encodes what goes into the path', async () => {
    const { api, sent } = client([empty()]);
    await api.followPerson({ params: { handle: 'a/b?c' } }).catch(() => undefined);
    expect(new URL(sent[0]?.url ?? '').pathname).toContain('a%2Fb%3Fc');
  });

  it('sends the token with changes only, and If-Match when given', async () => {
    const { api, sent } = client([Response.json(session), empty()]);
    await api.getSession();
    await api.editRack({ body: {}, ifMatch: '"7"' }).catch(() => undefined);
    expect(sent[0]?.headers.has('X-CSRF-Token')).toBe(false);
    expect(sent[1]?.headers.get('X-CSRF-Token')).toBe('old');
    expect(sent[1]?.headers.get('If-Match')).toBe('"7"');
  });

  it('gives each create a key of its own, and reuses one that is passed in', async () => {
    const { api, sent } = client([empty(), empty(), empty(), empty()]);
    await api.createReport(report);
    await api.createReport(report);
    await api.createReport(report, { idempotencyKey: 'again' });
    await api.createReport(report, { idempotencyKey: 'again' });
    const keys = sent.map((request) => request.headers.get('Idempotency-Key'));
    expect(keys[0]).toBeTruthy();
    expect(keys[0]).not.toBe(keys[1]);
    expect(keys.slice(2)).toEqual(['again', 'again']);
  });
});

describe('when things go wrong', () => {
  const failure = (reply: Response | Error) =>
    client([reply])
      .api.getSession()
      .catch((error: unknown) => error);

  it('passes on the problem the service described', async () => {
    const error = await failure(Response.json(problem, { status: 404 }));
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problem.title).toBe(problem.title);
  });

  it('makes a problem out of an error page from a proxy', async () => {
    const error = await failure(
      new Response('<h1>Bad gateway</h1>', { status: 502, statusText: 'Bad Gateway' }),
    );
    expect((error as ApiError).status).toBe(502);
    expect((error as ApiError).problem.title).toBe('Bad Gateway');
  });

  it.each([
    ['not JSON', new Response('<html>')],
    ['the wrong shape', Response.json({ unexpected: true })],
    ['an unexpected redirect', new Response(null, { status: 302 })],
  ])('calls a reply that is %s malformed, naming the operation', async (_, reply) => {
    const error = await failure(reply);
    expect(error).toBeInstanceOf(MalformedResponseError);
    expect((error as MalformedResponseError).operation).toBe('getSession');
  });

  it('calls a failed connection offline', async () => {
    expect(await failure(new TypeError('fetch failed'))).toBeInstanceOf(OfflineError);
  });

  it('lets an abort through as itself', async () => {
    const controller = new AbortController();
    controller.abort();
    const aborted = new DOMException('Stopped', 'AbortError');
    const { api, sent } = client([aborted]);
    await expect(api.getSession({}, { signal: controller.signal })).rejects.toBe(aborted);
    expect(sent[0]?.signal.aborted).toBe(true);
  });
});

describe('renewing the token', () => {
  it('sends a refused change once more, with the same body and key', async () => {
    const renewCsrfToken = vi.fn(() => Promise.resolve('new'));
    const { api, sent } = client([refused(), empty()], { renewCsrfToken });
    await api.createReport(report);
    expect(sent).toHaveLength(2);
    expect(sent[1]?.headers.get('X-CSRF-Token')).toBe('new');
    expect(sent[1]?.headers.get('Idempotency-Key')).toBe(sent[0]?.headers.get('Idempotency-Key'));
    expect(await sent[1]?.json()).toEqual(report.body);
  });

  it('tries only once, and gives up if refused again', async () => {
    const renewCsrfToken = vi.fn(() => Promise.resolve('new'));
    const { api, sent } = client([refused(), refused()], { renewCsrfToken });
    await expect(api.createReport(report)).rejects.toBeInstanceOf(ApiError);
    expect(sent).toHaveLength(2);
    expect(renewCsrfToken).toHaveBeenCalledOnce();
  });

  it.each([
    ['the token is unchanged', () => Promise.resolve('old')],
    ['there is no token for this person', () => Promise.resolve(null)],
    ['the session cannot be read', () => Promise.reject(new Error('no'))],
  ])('does not send again when %s', async (_, renewCsrfToken) => {
    const { api, sent } = client([refused()], { renewCsrfToken });
    await expect(api.createReport(report)).rejects.toMatchObject({ status: 403 });
    expect(sent).toHaveLength(1);
  });

  it('never renews for a read', async () => {
    const renewCsrfToken = vi.fn(() => Promise.resolve('new'));
    const { api } = client([refused()], { renewCsrfToken });
    await expect(api.getSession()).rejects.toMatchObject({ status: 403 });
    expect(renewCsrfToken).not.toHaveBeenCalled();
  });
});
