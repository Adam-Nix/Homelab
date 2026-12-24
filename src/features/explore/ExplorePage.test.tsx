import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RackSummary } from '~/api/contract/racks';
import { ExplorePage } from './ExplorePage';

const exploreRacks = vi.fn();
const listApps = vi.fn();

vi.mock('~/api/browser-client', () => ({
  browserApi: () =>
    Promise.resolve({
      exploreRacks,
      listApps,
      getSession: () =>
        Promise.resolve({ data: { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 } }),
    }),
}));

const rack = (handle: string, appCount = 1): RackSummary => ({
  owner: { handle, displayName: handle, sample: true },
  bio: '',
  finish: 'charcoal',
  hardware: [],
  appCount,
  size: 'small',
  topApps: [],
  sharedWithYou: 0,
  updatedAt: '2026-01-01T00:00:00Z',
});

const page = (items: RackSummary[], nextCursor: string | null = null) => ({
  data: { items, nextCursor },
  etag: null,
  savedAt: null,
});

function open(address: string) {
  const router = createMemoryRouter([{ path: '/explore', element: <ExplorePage /> }], {
    initialEntries: [address],
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  exploreRacks.mockReset().mockResolvedValue(page([rack('ada'), rack('bo', 3)]));
  listApps.mockReset().mockResolvedValue({ data: { items: [], nextCursor: null } });
});

describe('Explore', () => {
  it('shows racks with real plurals and says how many', async () => {
    open('/explore');
    expect(await screen.findByText('Showing 2 racks.')).toBeInTheDocument();
    expect(screen.getByText('1 app')).toBeInTheDocument();
    expect(screen.getByText('3 apps')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Media' })).toHaveAttribute('href', '/explore?purpose=media');
  });

  it('removes a filter from its chip and moves focus to the results', async () => {
    const router = open('/explore?size=small&purpose=media');
    await userEvent.click(await screen.findByRole('link', { name: 'Remove filter Purpose: Media' }));
    await waitFor(() => expect(router.state.location.search).toBe('?size=small'));
    expect(screen.getByRole('heading', { name: 'Racks' })).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Purpose' })).toHaveValue('');
  });

  it('puts typed words in the address, replacing as it goes', async () => {
    const router = open('/explore');
    await userEvent.type(screen.getByRole('searchbox'), 'dns');
    await waitFor(() => expect(router.state.location.search).toBe('?q=dns'));
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('searchbox')).toHaveValue('dns');
  });

  it('suggests which filter to loosen when nothing matches', async () => {
    exploreRacks.mockResolvedValue(page([]));
    open('/explore?q=zzz&size=small');
    expect(await screen.findByText('Try removing this filter: Search: “zzz”.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Remove that filter' })).toHaveAttribute(
      'href',
      '/explore?size=small',
    );
  });

  it('loads more only when asked, and focuses the first new rack', async () => {
    exploreRacks.mockResolvedValueOnce(page([rack('ada')], 'next')).mockResolvedValue(page([rack('bo')]));
    open('/explore');
    expect(await screen.findByText('Showing 1 rack. There are more.')).toBeInTheDocument();
    expect(exploreRacks).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    const results = screen.getByRole('region', { name: 'Racks' });
    await waitFor(() => expect(within(results).getByRole('link', { name: 'bo' })).toHaveFocus());
  });
});
