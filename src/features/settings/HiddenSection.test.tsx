import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { keys } from '~/api/queries';
import { ToastProvider } from '~/components/Toasts';
import { answer, renderScreen } from '../../../tests/support/screen';
import { HiddenSection } from './HiddenSection';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

const bo = { handle: 'bo', displayName: 'Bo' };

it.each([
  ['Unblock Bo', 'Bo is blocked again.'],
  ['Unmute Bo', 'Bo is muted again.'],
])('says what the undo of “%s” did', async (button, said) => {
  const nobody = { data: { blocked: [], muted: [] } };
  const calls = () => Promise.resolve(nobody);
  answer({ unblockPerson: calls, unmutePerson: calls, blockPerson: calls, mutePerson: calls });
  const client = new QueryClient();
  client.setQueryData(keys.hidden, { data: { blocked: [bo], muted: [bo] } });
  renderScreen(
    <ToastProvider>
      <HiddenSection />
    </ToastProvider>,
    { client },
  );
  await userEvent.click(screen.getByRole('button', { name: button }));
  await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
  expect(await screen.findByText(said)).toBeInTheDocument();
});
