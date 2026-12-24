// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { AppearanceSection } from '../settings/AppearanceSection';
import { NotificationsSection } from '../settings/NotificationsSection';
import { VisibilitySection } from '../settings/VisibilitySection';
import { DeleteSection } from '../settings/DeleteSection';
import { ProfileSection } from '../settings/ProfileSection';
import { JoinPage } from '../invite/JoinPage';
import { SignInPage } from './SignInPage';
import { SignUpPage } from './SignUpPage';

vi.mock('~/offline/use-my-rack', () => ({
  useMyRack: () => ({ rack: { visibility: 'private', items: [] }, edit: vi.fn() }),
}));
vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(() => new Promise(() => undefined)) }));

/** The page as the server sends it, before any script has run. */
function served(element: ReactNode) {
  const router = createMemoryRouter([{ path: '/', element }]);
  const html = renderToString(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return new DOMParser().parseFromString(html, 'text/html');
}

const settings = {
  handle: 'ada',
  displayName: 'Ada',
  bio: '',
  email: null,
  passkeys: 0,
  notifications: {
    copied: true,
    followed: true,
    'invite-used': true,
    weeklyRoundupEmail: false,
    push: false,
  },
};

describe('before the script is ready', () => {
  it.each([
    ['sign in', <SignInPage key="in" />],
    ['sign up', <SignUpPage key="up" />],
    ['profile', <ProfileSection key="profile" settings={settings} />],
    ['delete account', <DeleteSection key="delete" handle="ada" onDeleted={() => undefined} />],
  ])('%s puts nothing in the address and cannot be sent', (_, element) => {
    const page = served(element);
    const forms = [...page.querySelectorAll('form')];
    expect(forms.length).toBeGreaterThan(0);
    for (const form of forms) {
      expect(form.getAttribute('method')).toBe('post');
      for (const button of form.querySelectorAll('button[type="submit"]')) {
        expect(button.hasAttribute('disabled')).toBe(true);
      }
    }
  });

  it.each([
    ['notifications', <NotificationsSection key="n" settings={settings} />],
    ['appearance', <AppearanceSection key="a" />],
    ['who can see the rack', <VisibilitySection key="v" />],
  ])('%s cannot be changed, so that no click is lost', (_, element) => {
    const fields = [...served(element).querySelectorAll('input')];
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(field.closest('fieldset[disabled]')).not.toBeNull();
  });

  it('says an invite code does not work, in the page itself', () => {
    const page = served(<JoinPage code="NOPE99" failure={404} />);
    expect(page.querySelector('h1')?.textContent).toBe('This invite code doesn’t work');
  });

  it('does not blame the connection for a fault on our side', () => {
    const page = served(<JoinPage code="ABCD1234" failure={500} />);
    expect(page.body.textContent).toContain('That didn’t work on our side.');
    expect(page.body.textContent).not.toContain('Check your connection');
  });
});
