import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { clientLoader, meta } from '~/routes/explore';
import { Results } from './Results';
import { exploreList, readCursor } from './queries';

const exploreRacks = vi.fn();

vi.mock('~/api/browser-client', () => ({
  browserApi: () =>
    Promise.resolve({
      exploreRacks,
      listApps: () => Promise.resolve({ data: { items: [], nextCursor: null } }),
    }),
}));
vi.mock('~/app/route-data.server', () => ({ loadOnServer: vi.fn() }));
vi.mock('~/env.server', () => ({ env: {} }));

const page = { data: { items: [], nextCursor: 'abc' }, etag: null, savedAt: null };

describe('pages without script', () => {
  it('links to the next page until the script arrives', async () => {
    exploreRacks.mockResolvedValue(page);
    const client = new QueryClient();
    const api = () => import('~/api/browser-client').then(({ browserApi }) => browserApi());
    await client.infiniteQuery(exploreList(api, { size: 'small' }, 'start'));
    expect(exploreRacks).toHaveBeenCalledWith(
      { query: { size: 'small', cursor: 'start' } },
      expect.anything(),
    );
    const html = renderToString(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Results filters={{ size: 'small' }} apps={[]} cursor="start" onRemove={() => undefined} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html).toContain('href="/explore?size=small&amp;cursor=abc"');
    expect(html).toContain('Back to the first racks');
  });

  it('reads the cursor from the address, and asks search engines to skip those pages', () => {
    expect(readCursor(new URLSearchParams('cursor=abc'))).toBe('abc');
    expect(readCursor(new URLSearchParams(''))).toBeUndefined();
    // Only the part of the arguments that `meta` reads.
    const tags = meta({ loaderData: { paged: true, url: 'x', dehydrated: null } } as never);
    expect(tags).toContainEqual({ name: 'robots', content: 'noindex' });
    expect(JSON.stringify(tags)).not.toContain('canonical');
  });
});

describe('the route in the browser', () => {
  it('does not throw when the racks cannot be loaded', async () => {
    exploreRacks.mockRejectedValue(new Error('429'));
    const request = new Request('http://localhost/explore?q=dns');
    // Only the part of the arguments that the loader reads.
    await expect(clientLoader({ request } as never)).resolves.toMatchObject({ paged: false });
  });
});
