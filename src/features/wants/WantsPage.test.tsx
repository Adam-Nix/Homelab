import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { keys } from '~/api/queries';
import { WantsPage } from './WantsPage';
import { answer, appRef, renderScreen, someone } from './test-screen';

const api = vi.hoisted(() => ({
  listWants: vi.fn(),
  addWant: vi.fn(),
  removeWant: vi.fn(),
  installWant: vi.fn(),
}));
vi.mock('~/api/browser-client', () => ({ browserApi: () => Promise.resolve(api) }));

const want = (name: string, from: string | null) => ({
  id: `want_${name}`,
  app: appRef(name),
  from: from ? someone(from) : null,
  savedAt: '2026-12-01T10:00:00Z',
});
const immich = want('Immich', 'Mara');
const jellyfin = want('Jellyfin', null);

const rackWith = (credit: string | null) =>
  answer({ items: [{ app: appRef('Immich'), creditedTo: credit ? someone(credit) : null }] });

beforeEach(() => {
  vi.resetAllMocks();
  api.listWants.mockResolvedValue(answer({ items: [immich, jellyfin] }));
});

describe('want to try', () => {
  it('says where each idea came from', async () => {
    renderScreen(<WantsPage />);
    expect(await screen.findByRole('link', { name: 'Mara’s rack' })).toHaveAttribute('href', '/@mara');
    expect(screen.getByText('No rack to credit')).toBeVisible();
  });

  it('moves an installed app to the rack, credits the person and caches the new rack', async () => {
    api.installWant.mockResolvedValue(rackWith('Mara'));
    const client = renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Installed it: Immich' }));
    expect(await screen.findByText('Immich is at the top of your rack. Mara gets the credit.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'See your rack' })).toHaveAttribute('href', '/my-rack');
    expect(client.getQueryData(keys.myRack)).toMatchObject({ etag: '"1"' });
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Immich' })).toBeNull());
  });

  it('can be undone after removing, keeping where the idea came from', async () => {
    api.removeWant.mockResolvedValue(answer({ items: [jellyfin] }));
    api.addWant.mockResolvedValue(answer({ items: [immich, jellyfin] }));
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Immich from your list' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Jellyfin' })).toHaveFocus());
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(api.addWant).toHaveBeenCalledWith({ body: { appId: 'app_immich', from: 'mara' } });
    expect(await screen.findByRole('heading', { name: 'Immich' })).toBeVisible();
  });

  it('keeps the app on the list and says so when installing fails', async () => {
    api.installWant.mockRejectedValue(new Error('down'));
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Installed it: Immich' }));
    expect(await screen.findByText(/Immich wasn’t added to your rack/)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Immich' })).toBeVisible();
  });

  it('points to Explore when nothing is saved', async () => {
    api.listWants.mockResolvedValue(answer({ items: [] }));
    renderScreen(<WantsPage />);
    expect(await screen.findByRole('link', { name: 'Explore racks' })).toHaveAttribute('href', '/explore');
  });
});
