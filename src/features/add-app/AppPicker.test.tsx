import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineError } from '~/api/errors';
import AppPicker from './AppPicker';

const listApps = vi.fn();
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve({ listApps }) }));

const jellyfin = {
  id: 'app_1',
  slug: 'jellyfin',
  name: 'Jellyfin',
  images: [],
  summary: 'Streams your films',
  category: 'media',
  cable: 'blue',
  caution: null,
};

beforeEach(() => {
  listApps.mockReset();
  listApps.mockResolvedValue({ data: { items: [jellyfin], nextCursor: null } });
});

function open(ownAppIds: string[] = []) {
  const onPick = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AppPicker ownAppIds={ownAppIds} onPick={onPick} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onPick, box: screen.getByRole('combobox', { name: 'Find an app' }) };
}

describe('AppPicker', () => {
  it('asks the service what was typed, and hands over the choice', async () => {
    const { user, onPick, box } = open();
    await user.type(box, 'jelly');
    await waitFor(() =>
      expect(listApps).toHaveBeenLastCalledWith({ query: { q: 'jelly', limit: 60 } }, expect.anything()),
    );
    await user.click(await screen.findByRole('option', { name: 'Jellyfin' }));
    expect(onPick).toHaveBeenCalledWith({ appId: 'app_1' }, expect.objectContaining({ name: 'Jellyfin' }));
    expect(box).toHaveValue('');
  });

  it('shows apps already in the rack, and will not pick them', async () => {
    const { user, onPick, box } = open(['app_1']);
    await user.type(box, 'jelly');
    const option = await screen.findByRole('option', { name: 'Jellyfin' });
    expect(option).toHaveAttribute('aria-disabled', 'true');
    expect(option).toHaveTextContent('In your homelab');
    await user.click(option);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('says nothing matches only once the answer for what was typed is in', async () => {
    listApps.mockResolvedValue({ data: { items: [], nextCursor: null } });
    const { user, box } = open();
    await user.type(box, 'zzz');
    expect(await screen.findByText(/Nothing matches “zzz”/)).toBeInTheDocument();
    listApps.mockReturnValue(new Promise(() => undefined));
    await user.type(box, 'q');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByText(/Nothing matches/)).not.toBeInTheDocument();
  });

  it('opens no list when there is nothing to put in it', async () => {
    listApps.mockResolvedValue({ data: { items: [], nextCursor: null } });
    const { user, box } = open();
    await user.type(box, 'zzz');
    await screen.findByText(/Nothing matches/);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Type it in yourself' })).toBeVisible();
  });

  it('lets an app be typed in with no connection', async () => {
    listApps.mockRejectedValue(new OfflineError());
    const { user, onPick } = open();
    expect(await screen.findByText(/Search needs a connection/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Type it in yourself' }));
    await user.click(screen.getByRole('button', { name: 'Use this app' }));
    expect(screen.getByText('Give the app a name.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'My script');
    await user.click(screen.getByRole('button', { name: 'Use this app' }));
    expect(onPick).toHaveBeenCalledWith(
      { custom: { name: 'My script', category: 'other' } },
      expect.objectContaining({ slug: null, name: 'My script' }),
    );
  });
});
