import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, OfflineError } from '~/api/errors';
import { keys } from '~/api/queries';
import { WantsPage } from './WantsPage';
import { answer, appRef, renderScreen, someone } from '../../../tests/support/signed-in-screen';

const api = vi.hoisted(() => ({
  listWants: vi.fn(),
  addWant: vi.fn(),
  removeWant: vi.fn(),
  installWant: vi.fn(),
}));
const myRack = vi.hoisted(() => ({ visibility: 'public', edit: vi.fn() }));
vi.mock('~/offline/use-my-rack', () => ({
  useMyRack: () => ({ rack: { visibility: myRack.visibility }, edit: myRack.edit }),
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
  answer({
    owner: someone('Ada'),
    updatedAt: '2026-12-02T10:00:00Z',
    stopped: [],
    items: [{ app: appRef('Immich'), creditedTo: credit ? someone(credit) : null }],
  });

beforeEach(() => {
  vi.resetAllMocks();
  api.listWants.mockResolvedValue(answer({ items: [immich, jellyfin] }));
});

describe('want to try', () => {
  it('says where each idea came from', async () => {
    renderScreen(<WantsPage />);
    expect(await screen.findByRole('link', { name: 'Mara' })).toHaveAttribute('href', '/@mara');
    expect(screen.getByText('No homelab to credit')).toBeVisible();
  });

  it('moves an installed app to the rack, credits the person and caches the new rack', async () => {
    api.installWant.mockResolvedValue(rackWith('Mara'));
    const client = renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Installed it: Immich' }));
    expect(
      await screen.findByText('Immich is at the top of your homelab. Mara gets the credit.'),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'See your homelab' })).toHaveAttribute('href', '/my-homelab');
    expect(client.getQueryData(keys.myRack)).toMatchObject({ etag: '"1"' });
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Immich' })).toBeNull());
  });

  it.each([
    ['Installed it: Immich', 'installWant'],
    ['Remove Immich from your list', 'removeWant'],
  ] as const)('says it was already removed when "%s" finds nothing', async (name, call) => {
    api[call].mockRejectedValue(new ApiError({ type: 'about:blank', title: 'x', status: 404 }));
    renderScreen(<WantsPage />);
    const press = await screen.findByRole('button', { name });
    api.listWants.mockResolvedValue(answer({ items: [jellyfin] }));
    await userEvent.click(press);
    expect(await screen.findByText('Immich was already removed from your list.')).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Immich' })).toBeNull());
    expect(api.listWants).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { name: 'Jellyfin' })).toHaveFocus();
  });

  it.each([
    ['Installed it: Immich', 'installWant'],
    ['Remove Immich from your list', 'removeWant'],
  ] as const)('says you are offline when "%s" cannot be sent', async (name, call) => {
    api[call].mockRejectedValue(new OfflineError());
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name }));
    expect(await screen.findByText(/^You’re offline\./)).toBeVisible();
  });

  it('can be undone after removing, keeping where the idea came from', async () => {
    api.removeWant.mockResolvedValue(answer({ items: [jellyfin] }));
    api.addWant.mockResolvedValue(answer({ items: [immich, jellyfin] }));
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Immich from your list' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Jellyfin' })).toHaveFocus());
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(api.addWant).toHaveBeenCalledWith({ body: { appId: 'app_immich', from: 'mara' } });
    expect(await screen.findByText('Immich is back on your list')).toBeVisible();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Immich' })).toHaveFocus());
  });

  it('shows a request under way as busy, and blocks both actions on that row', async () => {
    api.installWant.mockReturnValue(new Promise(() => undefined));
    api.removeWant.mockReturnValue(new Promise(() => undefined));
    renderScreen(<WantsPage />);
    const install = (name: string) => screen.getByRole('button', { name: `Installed it: ${name}` });
    const remove = (name: string) => screen.getByRole('button', { name: `Remove ${name} from your list` });
    await screen.findByRole('button', { name: 'Installed it: Immich' });
    await userEvent.click(install('Immich'));
    await userEvent.click(remove('Jellyfin'));
    for (const name of ['Immich', 'Jellyfin']) {
      await userEvent.click(install(name));
      await userEvent.click(remove(name));
    }
    expect(install('Immich')).toHaveAttribute('aria-busy', 'true');
    expect(remove('Immich')).toHaveAttribute('aria-disabled', 'true');
    expect(install('Jellyfin')).toHaveAttribute('aria-disabled', 'true');
    expect(api.installWant).toHaveBeenCalledTimes(1);
    expect(api.removeWant).toHaveBeenCalledTimes(1);
  });

  it('brings nothing back when two removals are answered out of order', async () => {
    const replies: ((value: unknown) => void)[] = [];
    api.removeWant.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Immich from your list' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Jellyfin from your list' }));
    // The second was handled second, so its list has neither; the first still had Jellyfin.
    replies[1]?.(answer({ items: [] }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Jellyfin' })).toBeNull());
    replies[0]?.(answer({ items: [jellyfin] }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Immich' })).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Jellyfin' })).toBeNull();
  });

  it('puts back only what was undone', async () => {
    api.removeWant.mockResolvedValue(answer({ items: [] }));
    // An old reply that still lists the other one, which is gone by now.
    api.addWant.mockResolvedValue(answer({ items: [immich, jellyfin] }));
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Jellyfin from your list' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Jellyfin' })).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Remove Immich from your list' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Immich' })).toBeNull());
    const [undo] = screen.getAllByRole('button', { name: 'Undo' }).slice(-1);
    if (!undo) throw new Error('No undo');
    await userEvent.click(undo);
    expect(await screen.findByRole('heading', { name: 'Immich' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Jellyfin' })).toBeNull();
  });

  const installSecrets = async () => {
    const app = { ...appRef('Vaultwarden'), caution: 'password-manager' as const };
    api.listWants.mockResolvedValue(answer({ items: [{ ...immich, id: 'want_v', app }] }));
    api.installWant.mockResolvedValue(
      answer({ owner: someone('Ada'), stopped: [], items: [{ app, creditedTo: null }] }),
    );
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Installed it: Vaultwarden' }));
    await screen.findByText('Vaultwarden is at the top of your homelab.');
  };

  it('says gently that a password manager is now listed in public', async () => {
    myRack.visibility = 'public';
    myRack.edit.mockResolvedValue({ status: 'saved' });
    await installSecrets();
    expect(await screen.findByText(/Your homelab is public, so anyone can see/)).toBeVisible();
    expect(screen.getByText('Vaultwarden:')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Make my homelab link-only' }));
    expect(myRack.edit).toHaveBeenCalledWith({ kind: 'rack', input: { visibility: 'link' } });
  });

  it('says nothing about it when the rack is private', async () => {
    myRack.visibility = 'private';
    await installSecrets();
    expect(screen.queryByText(/Your homelab is public/)).toBeNull();
  });

  it('keeps the app on the list and says so when installing fails', async () => {
    api.installWant.mockRejectedValue(new Error('down'));
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Installed it: Immich' }));
    expect(await screen.findByText(/Immich wasn’t added to your homelab/)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Immich' })).toBeVisible();
  });

  it.each([
    ['installing', 'installWant', 'Installed it: Immich'],
    ['removing', 'removeWant', 'Remove Immich from your list'],
  ] as const)('offers the way back in when %s finds the session ended', async (_, call, name) => {
    api[call].mockRejectedValue(new ApiError({ type: 'about:blank', title: 'No', status: 401 }));
    renderScreen(<WantsPage />);
    await userEvent.click(await screen.findByRole('button', { name }));
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeVisible();
    expect(screen.queryByText(/Try again in a moment/)).toBeNull();
  });

  it('points to Explore when nothing is saved', async () => {
    api.listWants.mockResolvedValue(answer({ items: [] }));
    renderScreen(<WantsPage />);
    expect(await screen.findByRole('link', { name: 'Explore homelabs' })).toHaveAttribute('href', '/explore');
  });
});
