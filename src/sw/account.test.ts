// @vitest-environment node
import { currentEpoch, forgetAccount, handleIn, noteAccount, readAccount } from './account';
import { fakeCaches } from './fake-caches';
import { keeping } from './plugins';

beforeEach(() => vi.stubGlobal('caches', fakeCaches()));
afterEach(() => vi.unstubAllGlobals());

const nothing = () => Promise.resolve();
const savedCaches = () => caches.keys();

describe('whose copies these are', () => {
  it('empties the private caches when a different person turns up', async () => {
    await noteAccount('mara', nothing);
    await caches.open('private-data');
    await caches.open('catalogue');

    await noteAccount('mara', nothing);
    expect(await savedCaches()).toContain('private-data');

    const ended = vi.fn(nothing);
    await noteAccount('rowan', ended);
    expect(await savedCaches()).not.toContain('private-data');
    expect(await savedCaches()).toContain('catalogue');
    expect(await readAccount()).toEqual({ handle: 'rowan' });
    expect(ended).toHaveBeenCalledOnce();
  });

  it('empties them on signing out, and when the session has run out', async () => {
    for (const leave of [() => forgetAccount(nothing), () => noteAccount(null, nothing)]) {
      await noteAccount('mara', nothing);
      await caches.open('private-pages');
      await leave();
      expect(await savedCaches()).toEqual(['private-account']);
    }
  });

  it('does not count a visitor seen for the first time as a change', async () => {
    const before = currentEpoch();
    await noteAccount(null, nothing);
    expect(currentEpoch()).toBe(before);
  });

  it('reads the handle from a session or sign-in answer', () => {
    expect(handleIn({ person: { handle: 'mara' } })).toBe('mara');
    expect(handleIn({ session: { person: { handle: 'mara' } }, next: '/' })).toBe('mara');
    expect(handleIn({ person: null })).toBeNull();
    for (const body of [null, 'x', {}, { person: {} }]) expect(handleIn(body)).toBeUndefined();
  });

  it('refuses to keep an answer asked for before signing out', async () => {
    const plugin = keeping('private-data', { max: 5 });
    const state = {};
    const request = new Request('https://rack.example/v1/me/rack');
    const event = new Event('fetch') as ExtendableEvent; // The plugin never reads it.
    const keep = () => plugin.cacheWillUpdate?.({ request, response: new Response('{}'), state, event });

    await plugin.handlerWillStart?.({ request, state, event });
    expect(await keep()).toBeInstanceOf(Response);
    await forgetAccount(nothing);
    expect(await keep()).toBeNull();
  });

  it('marks an answer only when it comes from the saved copy', async () => {
    const plugin = keeping('private-data', { max: 5, label: true });
    const stored = new Response('{}', { headers: { 'X-Stored-At': '2026-03-01T10:00:00.000Z' } });
    const answer = await plugin.cachedResponseWillBeUsed?.({
      cacheName: 'private-data',
      request: new Request('https://rack.example/v1/me/rack'),
      cachedResponse: stored,
      event: new Event('fetch') as ExtendableEvent, // The plugin never reads it.
    });
    expect(answer?.headers.get('X-Saved-At')).toBe('2026-03-01T10:00:00.000Z');
  });
});
