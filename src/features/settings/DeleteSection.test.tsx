import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { browserApi } from '~/api/browser-client';
import { DeleteSection } from './DeleteSection';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

const deleteAccount = vi.fn(() => Promise.resolve({ data: null }));
const onDeleted = vi.fn();

function open() {
  // Only the one call this form makes.
  vi.mocked(browserApi).mockResolvedValue({ deleteAccount } as unknown as Awaited<
    ReturnType<typeof browserApi>
  >);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DeleteSection handle="ada" onDeleted={onDeleted} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('deleting the account', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does nothing until the handle is typed exactly', async () => {
    const user = open();
    await user.type(screen.getByRole('textbox', { name: 'Type ada to confirm' }), 'adaa');
    await user.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(screen.getByRole('alert')).toHaveFocus();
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
});
