import { ApiError, MalformedResponseError, OfflineError } from '~/api/errors';
import { browserQueryClient } from './query-client';
import { loadInBrowser, toRouteFailure } from './route-data';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

afterEach(() => {
  browserQueryClient().clear();
  vi.useRealTimers();
});

const query = (queryFn: () => Promise<unknown>) => () => [{ queryKey: ['test'], queryFn, retry: false }];

describe('loading in the browser', () => {
  it('returns as soon as a quick answer is in the cache', async () => {
    await loadInBrowser(query(() => Promise.resolve('here')));
    expect(browserQueryClient().getQueryData(['test'])).toBe('here');
  });

  it('stops waiting at 300 ms and lets the screen take over', async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    void loadInBrowser(query(() => new Promise(() => undefined))).then(done);
    await vi.advanceTimersByTimeAsync(299);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledWith({ dehydrated: null });
  });

  it('hands a quick failure to the route’s error screen', async () => {
    const failing = loadInBrowser(query(() => Promise.reject(new OfflineError('no'))));
    await expect(failing).rejects.toMatchObject({ data: { kind: 'offline' }, init: { status: 503 } });
  });

  it('leaves a late failure to the screen, without an unhandled rejection', async () => {
    vi.useFakeTimers();
    const late = () => new Promise((_, reject) => setTimeout(() => reject(new Error('late')), 1000));
    const loading = loadInBrowser(query(late));
    await vi.advanceTimersByTimeAsync(1100);
    await expect(loading).resolves.toEqual({ dehydrated: null });
    expect(browserQueryClient().getQueryState(['test'])?.status).toBe('error');
  });
});

describe('what a failure becomes', () => {
  it('keeps the service’s status, type and reference', () => {
    const error = new ApiError({ type: '/problems/x', title: 't', status: 429, reference: 'abc' });
    expect(toRouteFailure(error)).toMatchObject({
      data: { kind: 'refused', reference: 'abc', problemType: '/problems/x' },
      init: { status: 429 },
    });
  });

  it.each<[Error, string, number]>([
    [new OfflineError('no'), 'offline', 503],
    [new MalformedResponseError('getRack', 'x'), 'broken', 502],
    [new Error('bug'), 'broken', 502],
  ])('turns %o into %s', (error, kind, status) => {
    const failure = toRouteFailure(error);
    expect(failure).toMatchObject({ data: { kind }, init: { status } });
    expect(failure.data.reference).toHaveLength(8);
  });
});
