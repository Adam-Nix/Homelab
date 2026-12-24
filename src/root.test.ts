import { loadOnServer } from '~/app/route-data.server';
import { loader } from './root';

vi.mock('~/app/route-data.server', () => ({ loadOnServer: vi.fn() }));

afterEach(() => vi.useRealTimers());

const load = () => loader({ request: new Request('http://localhost/help') } as Parameters<typeof loader>[0]);

describe('the root loader', () => {
  it('sends the page after about a second when the service never answers', async () => {
    vi.useFakeTimers();
    vi.mocked(loadOnServer).mockReturnValue(new Promise(() => undefined));
    let done = false;
    const answer = load().finally(() => (done = true));
    await vi.advanceTimersByTimeAsync(900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toBe(true);
    expect((await answer).dehydrated).toBeNull();
  });

  it('hands on an answer that comes in time', async () => {
    const dehydrated = { queries: [], mutations: [] };
    vi.mocked(loadOnServer).mockResolvedValue({ dehydrated });
    expect((await load()).dehydrated).toBe(dehydrated);
  });
});
