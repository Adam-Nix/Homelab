import type { Session } from './contract/account';

const person = (handle: string) => ({ handle, displayName: handle, sample: true });
const session = (handle: string, csrfToken: string): Session => ({
  person: person(handle),
  role: 'member',
  csrfToken,
  unreadNotifications: 0,
});

/** Another tab has signed in: the old token is refused and the session now says `current`. */
async function followAfter(current: Session) {
  const sent: Request[] = [];
  vi.stubGlobal('fetch', (request: Request) => {
    sent.push(request);
    if (request.url.endsWith('/session')) return Promise.resolve(Response.json(current));
    const fine = request.headers.get('X-CSRF-Token') === current.csrfToken;
    const body = fine ? { people: [], apps: [] } : { type: 't', title: 't', status: 403 };
    return Promise.resolve(Response.json(body, { status: fine ? 200 : 403 }));
  });
  vi.resetModules();
  const { browserApi, setRequestSession } = await import('./browser-client');
  setRequestSession(session('ada', 'old'));
  const api = await browserApi();
  const result = api.followPerson({ params: { handle: 'mara' } });
  return { result, changes: () => sent.filter((request) => request.method !== 'GET') };
}

afterEach(() => vi.unstubAllGlobals());

it('renews the token when the same person signed in again', async () => {
  const { result, changes } = await followAfter(session('ada', 'new'));
  await expect(result).resolves.toMatchObject({ data: { people: [] } });
  expect(changes()).toHaveLength(2);
});

it('never sends a change as someone else', async () => {
  const { result, changes } = await followAfter(session('rowan', 'new'));
  await expect(result).rejects.toMatchObject({ problem: { status: 403 } });
  expect(changes()).toHaveLength(1);
});

it('keeps its token when a saved session, which has none, is read', async () => {
  const sent: Request[] = [];
  vi.stubGlobal('fetch', (request: Request) => {
    sent.push(request);
    return Promise.resolve(Response.json({ people: [], apps: [] }));
  });
  const saved = vi.fn();
  window.addEventListener('app:saved', saved);
  vi.resetModules();
  const { browserApi, setRequestSession } = await import('./browser-client');
  setRequestSession(session('ada', 'working'));
  setRequestSession(session('ada', ''));
  await (await browserApi()).followPerson({ params: { handle: 'mara' } });
  expect(sent[0]?.headers.get('X-CSRF-Token')).toBe('working');
  expect(saved).toHaveBeenCalledOnce();
  window.removeEventListener('app:saved', saved);
});
