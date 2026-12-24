import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { browserApi } from '~/api/browser-client';
import { ApiError, OfflineError } from '~/api/errors';
import { DeleteSection } from './DeleteSection';
import { renderScreen } from '../../../tests/support/screen';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

const deleteAccount = vi.fn(() => Promise.resolve({ data: null }));
const onDeleted = vi.fn();

function open(calls: Record<string, unknown> = {}) {
  // Only the one call this form makes.
  vi.mocked(browserApi).mockResolvedValue({ deleteAccount, ...calls } as unknown as Awaited<
    ReturnType<typeof browserApi>
  >);
  renderScreen(<DeleteSection handle="ada" onDeleted={onDeleted} />);
  return userEvent.setup();
}

describe('deleting the account', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does nothing until the handle is typed exactly', async () => {
    const user = open();
    await user.type(screen.getByRole('textbox', { name: 'Type ada to confirm' }), 'adaa');
    await user.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(screen.getByRole('alert')).toHaveFocus();
    const field = screen.getByRole('textbox', { name: 'Type ada to confirm' });
    expect(field.parentElement?.querySelector('[aria-live]')).toHaveAttribute('aria-live', 'off');
    expect(screen.getByRole('link', { name: 'Type your handle, ada, exactly.' })).toBeVisible();
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('deletes once it is, and says so', async () => {
    const user = open();
    await user.type(screen.getByRole('textbox', { name: 'Type ada to confirm' }), '@ada');
    await user.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(deleteAccount).toHaveBeenCalledWith({ body: { confirmHandle: 'ada' } });
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  const lose = async (person: unknown, available = true, failure: Error = new OfflineError('gone')) => {
    deleteAccount.mockRejectedValueOnce(failure);
    const user = open({
      getSession: () => Promise.resolve({ data: { person } }),
      checkHandle: () => Promise.resolve({ data: { handle: 'ada', available } }),
    });
    await user.type(screen.getByRole('textbox', { name: 'Type ada to confirm' }), 'ada');
    await user.click(screen.getByRole('button', { name: 'Delete my account' }));
  };

  it('treats a lost reply as deleted when nobody is signed in and the handle is free', async () => {
    await lose(null);
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  it('says it can’t tell when the session has gone but the handle has not', async () => {
    const unavailable = new ApiError({ type: 'about:blank', title: 'Down', status: 503 });
    await lose(null, false, unavailable);
    expect(await screen.findByText(/couldn’t tell whether your account was deleted/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Sign in to see' })).toBeVisible();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('says the reply was lost while the account is still there', async () => {
    await lose({ handle: 'ada' });
    expect(await screen.findByText(/^You’re offline/)).toBeVisible();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
