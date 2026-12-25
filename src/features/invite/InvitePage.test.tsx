import { screen } from '@testing-library/react';
import { answer, renderScreen } from '../../../tests/support/screen';
import { InvitePage } from './InvitePage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));

it('gives one link to send, with the code already in it', async () => {
  answer({
    getInvite: () => Promise.resolve({ data: { code: 'JQ6KF8H5', joined: 0, finishesUnlocked: false } }),
  });
  renderScreen(<InvitePage />);
  const link = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Link' });
  expect(link.value).toMatch(/\/join\/JQ6KF8H5$/);
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  expect(screen.getByText(/nothing to type in/)).toBeVisible();
});
