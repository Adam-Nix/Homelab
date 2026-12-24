import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { marks } from '~/offline/marks';
import { countWaiting } from '~/offline/private-data';
import { SignInPage } from './SignInPage';
import { SignUpPage } from './SignUpPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));
vi.mock('~/offline/private-data', () => ({ countWaiting: vi.fn(), guardAccount: vi.fn() }));

const get = vi.fn((_options: CredentialRequestOptions) => new Promise<never>(() => undefined));

function open(page: React.ReactNode) {
  const api = {
    getSession: () =>
      Promise.resolve({ data: { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 } }),
    passkeySignInOptions: () =>
      Promise.resolve({ data: { challengeId: 'c', publicKey: { challenge: 'AQ' } } }),
  };
  vi.mocked(browserApi).mockResolvedValue(api as unknown as Awaited<ReturnType<typeof browserApi>>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={createMemoryRouter([{ path: '/', element: page }])} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.stubGlobal('PublicKeyCredential', { isConditionalMediationAvailable: () => Promise.resolve(true) });
  vi.stubGlobal('navigator', { credentials: { get } });
});
afterEach(() => vi.unstubAllGlobals());

const passkeyButton = () => screen.getByRole('button', { name: 'Sign in with a passkey' });

it('says what another account would cost before any passkey can be picked', async () => {
  marks.adopt('mara');
  let count: (value: number) => void = () => undefined;
  vi.mocked(countWaiting).mockReturnValue(new Promise((resolve) => (count = resolve)));
  get.mockImplementationOnce(() => {
    // Autofill begins only with the words already on the page.
    expect(screen.getByText(/^1 change is waiting on this device/)).toBeInTheDocument();
    return new Promise<never>(() => undefined);
  });
  open(<SignInPage />);
  await vi.waitFor(() => expect(countWaiting).toHaveBeenCalled());
  expect(passkeyButton()).toBeDisabled();
  expect(get).not.toHaveBeenCalled();
  count(1);
  expect(await screen.findByText(/Your own account keeps it\.$/)).toBeVisible();
  await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
  expect(passkeyButton()).toBeEnabled();
});

it('says plainly on sign-up that a new account deletes them', async () => {
  marks.adopt('mara');
  vi.mocked(countWaiting).mockResolvedValue(2);
  open(<SignUpPage />);
  expect(await screen.findByText(/^2 changes are waiting.*making one deletes them/)).toBeVisible();
});

it('does not count or wait on a device nobody has signed in on', async () => {
  open(<SignInPage />);
  expect(passkeyButton()).toBeEnabled();
  await vi.waitFor(() => expect(get).toHaveBeenCalled());
  expect(countWaiting).not.toHaveBeenCalled();
});
