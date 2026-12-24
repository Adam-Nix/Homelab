// @vitest-environment node
import { forgetAccount, noteAccount } from './account';
import { fakeCaches } from './fake-caches';

// Build-time and worker globals that the module reads as it loads.
vi.hoisted(() => {
  vi.stubGlobal('SW_VERSION', 'test');
  vi.stubGlobal('self', { location: new URL('https://rack.example/sw.js') });
});

const asked: string[] = [];
let status = 200;

beforeEach(() => {
  asked.length = 0;
  status = 200;
  vi.stubGlobal('caches', fakeCaches());
  vi.stubGlobal('self', { location: new URL('https://rack.example/sw.js') });
  vi.stubGlobal('fetch', (path: string) => {
    asked.push(path);
    return Promise.resolve(new Response('{}', { status }));
  });
});
afterEach(() => vi.unstubAllGlobals());

const nothing = () => Promise.resolve();
const keepPage = async (path: string) => (await import('./routes')).keepPage(path);
const kept = async (name: string) =>
  (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname).sort();

describe('making a shown page whole', () => {
  it('fetches the page and its answers once, whichever half was there', async () => {
    await noteAccount('mara', nothing);
    await (await caches.open('private-data')).put('/v1/me/wants', new Response('{}'));
    await keepPage('/want-to-try');
    await keepPage('/want-to-try');
    expect(asked).toEqual(['/want-to-try']);
    expect(await kept('private-pages')).toEqual(['/want-to-try']);

    await keepPage('/@rowan');
    expect(await kept('private-rack-pages')).toEqual(['/@rowan']);
    expect(await kept('private-racks')).toEqual(['/v1/racks/rowan']);
  });

  it('asks for nothing that may not be kept, or that a visitor cannot have', async () => {
    await forgetAccount(nothing);
    await keepPage('/want-to-try');
    await keepPage('/@rowan?key=secret');
    await keepPage('/join/CODE');
    await keepPage('/help');
    expect(asked).toEqual([]);
  });

  it('keeps nothing the service refuses', async () => {
    await noteAccount('mara', nothing);
    status = 401;
    await keepPage('/want-to-try');
    expect(await kept('private-pages')).toEqual([]);
    expect(await kept('private-data')).toEqual([]);
  });
});
