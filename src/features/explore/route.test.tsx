import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/api/errors';
import { loadOnServer } from '~/app/route-data.server';
import { clientLoader, loader, meta } from '~/routes/explore';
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
    expect(html).toContain('Back to the first homelabs');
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

describe('a cursor the service refuses', () => {
  const refused = { type: '/problems/validation', title: 'x', status: 400 };

  it('sends the server back to the first page of the same filters', async () => {
    vi.mocked(loadOnServer).mockRejectedValue({ init: { status: 400 } });
    const request = new Request('http://localhost/explore?q=dns&cursor=abc');
    // Only the part of the arguments that the loader reads.
    const thrown: unknown = await loader({ request } as never).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get('location')).toBe('/explore?q=dns');
  });

  it('does the same within the app', async () => {
    exploreRacks.mockImplementation(({ query }: { query: { cursor?: string } }) =>
      query.cursor ? Promise.reject(new ApiError(refused)) : Promise.resolve(page),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/explore?cursor=abc']}>
          <Routes>
            <Route path="/explore" element={<Stale />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('at /explore')).toBeInTheDocument();
  });
});

function Stale() {
  const [search] = useSearchParams();
  const cursor = readCursor(search);
  if (!cursor) return <p>at /explore{search.toString()}</p>;
  return <Results filters={{}} apps={[]} cursor={cursor} onRemove={() => undefined} />;
}

describe('the route in the browser', () => {
  it('does not throw when the racks cannot be loaded', async () => {
    exploreRacks.mockRejectedValue(new Error('429'));
    const request = new Request('http://localhost/explore?q=dns');
    // Only the part of the arguments that the loader reads.
    await expect(clientLoader({ request } as never)).resolves.toMatchObject({ paged: false });
  });
});
