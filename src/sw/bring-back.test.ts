// @vitest-environment node
import type * as Module from './bring-back';

let bringBack: typeof Module.bringBack;
let pagesLost: typeof Module.pagesLost;
let who: string | null = 'mara';
const fetched: string[] = [];
const fetchPage = (path: string) => {
  fetched.push(path);
  return Promise.resolve(true);
};
const start = () => bringBack(fetchPage, () => Promise.resolve(who));

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  ({ bringBack, pagesLost } = await import('./bring-back'));
  who = 'mara';
  fetched.length = 0;
});
afterEach(() => vi.useRealTimers());

describe('bringing back the pages a change deleted', () => {
  it('waits until the changes stop, then fetches each page once', async () => {
    pagesLost('mara', ['/settings', '/about']);
    const first = start();
    await vi.advanceTimersByTimeAsync(2000);
    pagesLost('mara', ['/settings']);
    const second = start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetched).toEqual([]);
    await vi.advanceTimersByTimeAsync(2000);
    await Promise.all([first, second]);
    expect(fetched).toEqual(['/about', '/settings']);
  });

  it('fetches only the newest dozen', async () => {
    pagesLost(
      'mara',
      Array.from({ length: 30 }, (_, index) => `/apps/${index}`),
    );
    const done = start();
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(fetched).toHaveLength(12);
    expect(fetched[0]).toBe('/apps/18');
    expect(fetched[11]).toBe('/apps/29');
  });

  it('fetches nothing for whoever signs in next', async () => {
    pagesLost('mara', ['/settings']);
    const done = start();
    who = 'rowan';
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    pagesLost('rowan', []);
    const after = start();
    await vi.advanceTimersByTimeAsync(3000);
    await after;
    expect(fetched).toEqual([]);
  });

  it('fetches a page again when a change overtook its answer', async () => {
    pagesLost('mara', ['/settings']);
    const overtaken = bringBack(
      () => Promise.resolve(false),
      () => Promise.resolve(who),
    );
    await vi.advanceTimersByTimeAsync(3000);
    await overtaken;
    const done = start();
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(fetched).toEqual(['/settings']);
  });

  it('keeps what it could not fetch for the next time', async () => {
    pagesLost('mara', ['/settings']);
    const failed = expect(
      bringBack(
        () => Promise.reject(new TypeError('offline')),
        () => Promise.resolve(who),
      ),
    ).rejects.toThrow('offline');
    await vi.advanceTimersByTimeAsync(3000);
    await failed;
    pagesLost('mara', []);
    const done = start();
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(fetched).toEqual(['/settings']);
  });
});
