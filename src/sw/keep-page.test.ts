// @vitest-environment node
import { forgetAccount, noteAccount } from './account';
import { fakeCaches } from './fake-caches';
import { signedIn } from './pages';
import { storeFor } from './policy';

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

  it('keeps every page of yours exactly where it would be kept if asked for', async () => {
    const origin = 'https://rack.example';
    for (const [path, answers = []] of Object.entries(signedIn)) {
      vi.stubGlobal('caches', fakeCaches());
      await noteAccount('mara', nothing);
      await keepPage(path);
      const asks = [{ path, mode: 'navigate' }, ...answers.map((one) => ({ path: one, mode: 'cors' }))];
      for (const { path: address, mode } of asks) {
        const store = storeFor({ method: 'GET', url: new URL(address, origin), mode }, origin);
        expect(store, address).toBeDefined();
        expect(await kept(store?.cacheName ?? ''), address).toContain(address);
      }
      const all = await Promise.all((await caches.keys()).map(kept));
      // The account record, and nothing beyond what the page would have asked for.
      expect(all.flat(), path).toHaveLength(asks.length + 1);
    }
  });

  it('fetches nothing for someone saving data', async () => {
    await noteAccount('mara', nothing);
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    await keepPage('/want-to-try');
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
