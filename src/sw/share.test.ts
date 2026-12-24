// @vitest-environment node
import { forgetAccount, noteAccount } from './account';
import { fakeCaches } from './fake-caches';
import { dropShared, keptFor, lasting, sweepShared, takeShared } from './share';

// Read by a dependency as it loads.
vi.hoisted(() => vi.stubGlobal('self', globalThis));

beforeEach(() => vi.stubGlobal('caches', fakeCaches()));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const nothing = () => Promise.resolve();

/** As left on the device by a share, once the worker's memory has gone. */
const left = async (owner: string | null, at = Date.now()) =>
  (await caches.open('shared-text')).put('/__shared', Response.json({ text: 'kept', at, owner }));

describe('what is written down of shared text', () => {
  it('keeps the image names of a Compose file and nothing else from it', () => {
    const compose =
      'services:\n  a:\n    image: "nginx:1" # web\n    environment:\n      PASSWORD: hunter2\n';
    expect(lasting(compose)).toBe('services:\n  app1:\n    image: nginx:1\n');
  });

  it('keeps one short line, and no other long text', () => {
    expect(lasting(' https://github.com/jellyfin/jellyfin ')).toBe('https://github.com/jellyfin/jellyfin');
    expect(lasting('A=1\nB=2')).toBeNull();
    expect(lasting('a'.repeat(2001))).toBeNull();
  });
});

describe('handing it over after signing in', () => {
  it('gives what a visitor shared to whoever signs in, once', async () => {
    await left(null);
    await noteAccount('mara', nothing);
    expect(await takeShared()).toBe('kept');
    expect(await takeShared()).toBeNull();
  });

  it('gives it only to the person who shared it', async () => {
    await left('mara');
    await noteAccount('rowan', nothing);
    expect(await takeShared()).toBeNull();
    await left('mara');
    await forgetAccount(nothing);
    expect(await takeShared()).toBeNull();
  });

  it('forgets it after an hour, and on request', async () => {
    await left(null, Date.now() - keptFor - 1);
    expect(await takeShared()).toBeNull();
    await left(null, Date.now() - keptFor - 1);
    await sweepShared();
    expect(await caches.keys()).not.toContain('shared-text');
    await left(null);
    await dropShared();
    expect(await takeShared()).toBeNull();
  });
});
