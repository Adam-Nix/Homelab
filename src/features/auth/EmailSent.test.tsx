import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, problemTypes } from '~/api/errors';
import { answer, renderScreen } from '../../../tests/support/screen';
import { SignInPage } from './SignInPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));

const visitor = { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };
const sent = { data: { expiresAt: '2030-01-01T10:15:00Z', mailed: true } };
const sendEmailLink = vi.fn();

async function sendOne() {
  sendEmailLink.mockResolvedValue(sent);
  answer({ sendEmailLink, getSession: () => Promise.resolve({ data: visitor }) });
  renderScreen(<SignInPage />);
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'jo@example.com');
  await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
  await screen.findByRole('heading', { name: 'Check your email' });
  await act(() => vi.advanceTimersByTimeAsync(31_000));
  return user;
}

describe('the sent screen', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it('stays while sending again and says it went', async () => {
    const user = await sendOne();
    await user.click(screen.getByRole('button', { name: 'Send it again' }));
    expect(await screen.findByText(/^Sent again/)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  });

  it('stays and says why when sending again is refused', async () => {
    const user = await sendOne();
    sendEmailLink.mockRejectedValue(
      new ApiError({ type: problemTypes.tooManyRequests, title: 'Slow down', status: 429 }),
    );
    await user.click(screen.getByRole('button', { name: 'Send it again' }));
    expect(await screen.findByText(/^Too many tries at once/)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  });

  it('says what to do when nothing arrives', async () => {
    await sendOne();
    expect(screen.getByText(/that address probably has no account yet/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/sign-up');
  });

  it('puts focus in the address field when changing it', async () => {
    const user = await sendOne();
    await user.click(screen.getByRole('button', { name: 'Use a different address' }));
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveFocus();
  });

  it('says nothing was sent where the site has no mail server', async () => {
    sendEmailLink.mockResolvedValue({ data: { ...sent.data, mailed: false } });
    answer({ sendEmailLink, getSession: () => Promise.resolve({ data: visitor }) });
    renderScreen(<SignInPage />);
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'jo@example.com');
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
    expect(await screen.findByRole('heading', { name: 'Ask for your link' })).toHaveFocus();
    expect(screen.getByText(/nothing was sent/)).toHaveTextContent('jo@example.com');
    expect(screen.queryByRole('button', { name: 'Send it again' })).not.toBeInTheDocument();
    expect(screen.queryByText(/on its way/)).not.toBeInTheDocument();
    // Someone without an account gets the same page, so it says where to make one.
    expect(screen.getByText(/only for an address that already has an account/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/sign-up');
  });
});
