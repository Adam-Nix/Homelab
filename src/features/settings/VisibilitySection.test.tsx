import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMyRack } from '~/offline/use-my-rack';
import { renderScreen } from '../../../tests/support/screen';
import { VisibilitySection } from './VisibilitySection';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));
vi.mock('~/offline/use-my-rack', () => ({ useMyRack: vi.fn() }));

const edit = vi.fn(() => Promise.resolve({ status: 'saved' }));

it('says, before and after saving, what switching to public would show', async () => {
  const user = userEvent.setup();
  vi.mocked(useMyRack).mockReturnValue({
    rack: {
      owner: { handle: 'jo' },
      visibility: 'private',
      items: [{ app: { name: 'Tailscale', caution: 'remote-access' } }],
    },
    edit,
  } as unknown as ReturnType<typeof useMyRack>);
  renderScreen(<VisibilitySection />);
  expect(screen.queryByText(/Your rack is public/)).toBeNull();

  await user.click(screen.getByRole('radio', { name: /^Public/ }));
  expect(screen.getByText('Tailscale:')).toBeVisible();
  expect(screen.getByText(/how you reach your server from outside/)).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Make my rack link-only' }));
  expect(edit).toHaveBeenCalledWith({ kind: 'rack', input: { visibility: 'link' } });
  expect(screen.getByRole('radio', { name: /^Only people with the link/ })).toBeChecked();
});
