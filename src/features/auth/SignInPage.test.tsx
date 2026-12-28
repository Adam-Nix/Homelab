import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { SignInPage } from './SignInPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));

const get = vi.fn();
const api = {
  getSession: () =>
    Promise.resolve({ data: { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 } }),
  passkeySignInOptions: () => Promise.resolve({ data: { challengeId: 'c', publicKey: { challenge: 'AQ' } } }),
};

function open(address = '/') {
  // Only the calls this page makes.
  vi.mocked(browserApi).mockResolvedValue(api as unknown as Awaited<ReturnType<typeof browserApi>>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider
        router={createMemoryRouter([{ path: '/', element: <SignInPage /> }], { initialEntries: [address] })}
      />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('signing in', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['/?why=follow', /^Sign in to follow\./],
    ['/?why=compare', /^Sign in to compare that homelab with yours\./],
    ['/', /^Use the passkey on this device/],
    ['/?why=Your+account+is+locked', /^Use the passkey on this device/],
    ['/?why=constructor', /^Use the passkey on this device/],
  ])('says why it is asking at %s, in words of its own', (address, lead) => {
    open(address);
    expect(screen.getByText(lead)).toBeVisible();
    expect(screen.queryByText(/locked/)).not.toBeInTheDocument();
  });

  it('offers only email where passkeys do not work', () => {
    open();
    expect(screen.queryByRole('button', { name: 'Sign in with a passkey' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveAttribute(
      'autocomplete',
      'username webauthn',
    );
  });

  it('treats a closed passkey prompt as a choice, with email still there', async () => {
    vi.stubGlobal('PublicKeyCredential', {});
    get.mockRejectedValue(new DOMException('closed', 'NotAllowedError'));
    vi.stubGlobal('navigator', { credentials: { get } });
    const user = open();
    await user.click(screen.getByRole('button', { name: 'Sign in with a passkey' }));
    expect(await screen.findByText(/^Nothing happened/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
  });
});
