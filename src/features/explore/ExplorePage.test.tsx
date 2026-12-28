import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineError } from '~/api/errors';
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

/** `slow` holds back any navigation to other filters, like a poor connection. */
function open(address: string, slow = 0) {
  const router = createMemoryRouter(
    [
      {
        id: 'explore',
        path: '/explore',
        element: <ExplorePage />,
        loader: () => new Promise((resolve) => setTimeout(() => resolve(null), slow)),
      },
    ],
    { initialEntries: [address], hydrationData: { loaderData: { explore: null } } },
  );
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
    expect(await screen.findByText('Showing 2 homelabs.')).toBeInTheDocument();
    expect(screen.getByText('1 app')).toBeInTheDocument();
    expect(screen.getByText('3 apps')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Media' })).toHaveAttribute('href', '/explore?purpose=media');
  });

  it('removes a filter from its chip and moves focus to the results', async () => {
    const router = open('/explore?size=small&purpose=media');
    await userEvent.click(await screen.findByRole('link', { name: 'Remove filter Purpose: Media' }));
    await waitFor(() => expect(router.state.location.search).toBe('?size=small'));
    // The router knows before the page is drawn.
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Homelabs' })).toHaveFocus());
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
    expect(await screen.findByText('Showing 1 homelab. There are more.')).toBeInTheDocument();
    expect(exploreRacks).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    const results = screen.getByRole('region', { name: 'Homelabs' });
    await waitFor(() => expect(within(results).getByRole('link', { name: 'bo' })).toHaveFocus());
  });

  it('moves focus to the results after a browse link', async () => {
    const router = open('/explore');
    await userEvent.click(await screen.findByRole('link', { name: 'Media' }));
    await waitFor(() => expect(router.state.location.search).toBe('?purpose=media'));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Homelabs' })).toHaveFocus());
  });

  it('moves focus to the results after "Remove that filter"', async () => {
    exploreRacks.mockResolvedValue(page([]));
    const router = open('/explore?size=small');
    await userEvent.click(await screen.findByRole('link', { name: 'Remove that filter' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Homelabs' })).toHaveFocus());
  });

  it('keeps the purposes folded on a narrow screen', () => {
    open('/explore');
    expect(screen.getByRole('link', { name: 'Media' }).closest('details')).not.toHaveAttribute('open');
  });

  it('replaces the history entry when a list changes', async () => {
    const router = open('/explore');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Size of setup' }), 'small');
    await waitFor(() => expect(router.state.location.search).toBe('?size=small'));
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('drops words still waiting when a slow navigation to other filters starts', async () => {
    const router = open('/explore?size=small', 600);
    await userEvent.type(screen.getByRole('searchbox'), 'dns');
    await userEvent.click(screen.getByRole('link', { name: 'Clear filters' }));
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('keeps words typed right after clearing, and leaves the cursor with them', async () => {
    const router = open('/explore?q=old&size=small', 400);
    const box = screen.getByRole('searchbox');
    await userEvent.click(screen.getByRole('link', { name: 'Clear filters' }));
    await waitFor(() => expect(box).toHaveValue(''));
    await userEvent.type(box, 'dns');
    await waitFor(() => expect(router.state.location.search).toBe('?q=dns'), { timeout: 3000 });
    expect(box).toHaveValue('dns');
    expect(box).toHaveFocus();
  });

  it('keeps what was typed when the list fails to load', async () => {
    exploreRacks.mockRejectedValue(new OfflineError('gone'));
    open('/explore');
    await userEvent.type(screen.getByRole('searchbox'), 'dns');
    expect(await screen.findByRole('heading', { name: 'The homelabs didn’t load' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('dns');
  });

  it('does not move focus later when "Show more" failed', async () => {
    exploreRacks
      .mockResolvedValueOnce(page([rack('ada')], 'next'))
      .mockRejectedValueOnce(new OfflineError('gone'))
      .mockResolvedValue(page([rack('cy')]));
    open('/explore');
    await userEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText(/next homelabs didn’t load/)).toBeInTheDocument();
    const search = screen.getByRole('searchbox');
    search.focus();
    exploreRacks.mockResolvedValue(page([rack('ada'), rack('cy')]));
    await userEvent.type(search, 'a');
    expect(await screen.findByRole('link', { name: 'cy' })).not.toHaveFocus();
    expect(search).toHaveFocus();
  });
});
