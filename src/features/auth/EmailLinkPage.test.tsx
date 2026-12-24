import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { keys } from '~/api/queries';
import { ApiError, problemTypes } from '~/api/errors';
import { countWaiting } from '~/offline/private-data';
import { answer, renderScreen } from '../../../tests/support/screen';
import { EmailLinkPage } from './EmailLinkPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));
vi.mock('~/offline/private-data', () => ({ countWaiting: vi.fn(), guardAccount: vi.fn() }));

const mara = {
  person: { handle: 'mara', displayName: 'Mara', sample: true },
  role: 'member',
  csrfToken: 't',
  unreadNotifications: 0,
};

function open(session: unknown, waiting: number, openEmailLink = vi.fn()) {
  vi.mocked(countWaiting).mockResolvedValue(waiting);
  answer({ openEmailLink, getSession: () => Promise.resolve({ data: session }) });
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(keys.session, { data: session });
  renderScreen(<EmailLinkPage />, { path: '/auth/email?token=abcdefghijkl', client });
  return userEvent.setup();
}

describe('finishing with an email link', () => {
  it('says who is signed in and what the link would delete, with a way out', async () => {
    open(mara, 2);
    expect(screen.getByText(/^You’re signed in as Mara\./)).toBeVisible();
    expect(
      await screen.findByRole('button', { name: 'Sign in, even if it deletes 2 unsent changes' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Stay signed in as Mara' })).toHaveAttribute('href', '/my-rack');
  });

  it('says what would be deleted after a session has run out too', async () => {
    open({ person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 }, 2);
    expect(
      await screen.findByRole('button', { name: 'Sign in, even if it deletes 2 unsent changes' }),
    ).toBeVisible();
  });

  it('says one thing in the warning and on the button, and follows the count', async () => {
    open(mara, 1);
    expect(
      await screen.findByRole('button', { name: 'Sign in, even if it deletes 1 unsent change' }),
    ).toBeVisible();
    expect(screen.getByText(/different account deletes it\. Your own account keeps it\./)).toBeVisible();
    vi.mocked(countWaiting).mockResolvedValue(0);
    expect(await screen.findByRole('button', { name: 'Finish signing in' }, { timeout: 3000 })).toBeVisible();
    expect(screen.queryByText(/waiting on this device/)).not.toBeInTheDocument();
  });

  it('keeps the plain button when nothing would be lost', async () => {
    open(mara, 0);
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Finish signing in' })).toBeEnabled());
    expect(screen.getByRole('link', { name: 'Stay signed in as Mara' })).toBeVisible();
  });

  it('moves to the heading when the link turns out to be used', async () => {
    const refused = new ApiError({ type: problemTypes.validation, title: 'Used', status: 422 });
    const user = open(
      { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 },
      0,
      vi.fn(() => Promise.reject(refused)),
    );
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Finish signing in' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Finish signing in' }));
    expect(await screen.findByRole('heading', { name: /used or has run out/ })).toHaveFocus();
  });
});
