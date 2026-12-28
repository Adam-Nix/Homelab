import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMyRack } from '~/offline/use-my-rack';
import { useUnsentVisibility } from '../privacy-check/use-unsent-visibility';
import { renderScreen } from '../../../tests/support/screen';
import { VisibilitySection } from './VisibilitySection';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));
vi.mock('~/offline/use-my-rack', () => ({ useMyRack: vi.fn() }));
vi.mock('../privacy-check/use-unsent-visibility', () => ({ useUnsentVisibility: vi.fn(() => null) }));

const edit = vi.fn(() => Promise.resolve({ status: 'saved' }));

it('says, before and after saving, what switching to public would show', async () => {
  const user = userEvent.setup();
  const showing = (visibility: string) =>
    vi.mocked(useMyRack).mockReturnValue({
      rack: {
        owner: { handle: 'jo' },
        visibility,
        items: [{ app: { name: 'Tailscale', caution: 'remote-access' } }],
      },
      edit,
      queued: [],
    } as unknown as ReturnType<typeof useMyRack>);
  showing('private');
  // As in the app, where a change shows in the rack at once.
  edit.mockImplementationOnce(() => {
    showing('link');
    return Promise.resolve({ status: 'saved' });
  });
  renderScreen(<VisibilitySection />);
  expect(screen.queryByText(/Your homelab is public/)).toBeNull();

  await user.click(screen.getByRole('radio', { name: /^Public/ }));
  expect(screen.getByText('Tailscale:')).toBeVisible();
  expect(screen.getByText(/how you reach your server from outside/)).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Make my homelab link-only' }));
  expect(edit).toHaveBeenCalledWith({ kind: 'rack', input: { visibility: 'link' } });
  expect(screen.getByRole('radio', { name: /^Only people with the link/ })).toBeChecked();
});

const waitingFor = (signInNeeded: boolean) => {
  vi.mocked(useUnsentVisibility).mockReturnValue({
    told: true,
    was: 'public',
    conflict: false,
    signInNeeded,
    kept: true,
  });
  vi.mocked(useMyRack).mockReturnValue({
    rack: { owner: { handle: 'jo' }, visibility: 'link', linkKey: 'k', items: [] },
    queued: [{ kind: 'rack', input: { visibility: 'link' } }],
    keptAfterReload: true,
    signInNeeded,
    edit,
  } as unknown as ReturnType<typeof useMyRack>);
};

it('says others still see the old setting while a change waits, and offers no link yet', () => {
  waitingFor(false);
  renderScreen(<VisibilitySection />);
  expect(screen.getByText(/others still see the old setting/)).toBeVisible();
  expect(screen.queryByRole('textbox', { name: 'Your private link' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
});

it('shows the way to sign in when the change waits for that', () => {
  waitingFor(true);
  renderScreen(<VisibilitySection />);
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

it('asks for a choice, and does not say it will be sent, when another device changed the rack too', () => {
  waitingFor(false);
  const state = vi.mocked(useMyRack)();
  vi.mocked(useMyRack).mockReturnValue({ ...state, conflict: { mine: state.rack, theirs: state.rack } });
  renderScreen(<VisibilitySection />);
  expect(screen.getByRole('alert')).toHaveTextContent('Not sent');
  expect(screen.getByRole('link', { name: 'Choose which version to keep' })).toHaveAttribute(
    'href',
    '/my-homelab',
  );
  expect(screen.queryByText(/others still see the old setting/)).toBeNull();
});
