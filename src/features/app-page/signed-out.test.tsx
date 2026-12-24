/** Follow and save on an app’s page, once the session has ended. */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '~/api/errors';
import { keys } from '~/api/queries';
import { ToastProvider } from '~/components/Toasts';
import { appRef } from '../../../tests/support/signed-in-screen';
import { answer, renderScreen } from '../../../tests/support/screen';
import { QueryClient } from '@tanstack/react-query';
import { WantButton } from '../wants/WantButton';
import { FollowApp } from './FollowApp';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

const ended = () => Promise.reject(new ApiError({ type: 'about:blank', title: 'No', status: 401 }));

it.each([
  [
    'following an app',
    <FollowApp key="f" slug="immich" name="Immich" following={false} />,
    'Follow this app',
  ],
  ['unfollowing it', <FollowApp key="u" slug="immich" name="Immich" following />, 'Stop following'],
  ['Want to try', <WantButton key="w" app={appRef('Immich')} wanted={false} />, 'Want to try'],
])('%s offers the way back in', async (_, element, name) => {
  answer({ followApp: ended, unfollowApp: ended, addWant: ended });
  const client = new QueryClient();
  const person = { handle: 'jo', displayName: 'Jo', sample: false };
  client.setQueryData(keys.session, { data: { person, role: 'member' } });
  renderScreen(<ToastProvider>{element}</ToastProvider>, { client });
  await userEvent.click(screen.getByRole('button', { name }));
  expect(await screen.findByText(/You’ve been signed out/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible();
});
