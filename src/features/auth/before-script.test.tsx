// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { keys, queries } from '~/api/queries';
import { SettingsPage } from '../settings/SettingsPage';
import { WelcomePage } from '../welcome/WelcomePage';
import { AppearanceSection } from '../settings/AppearanceSection';
import { NotificationsSection } from '../settings/NotificationsSection';
import { VisibilitySection } from '../settings/VisibilitySection';
import { DataSection } from '../settings/DataSection';
import { SignOutSection } from '../settings/SignOutSection';
import { HardwareStep } from '../welcome/HardwareStep';
import { DeleteSection } from '../settings/DeleteSection';
import { ProfileSection } from '../settings/ProfileSection';
import { JoinPage } from '../invite/JoinPage';
import { SignInPage } from './SignInPage';
import { SignUpPage } from './SignUpPage';

vi.mock('~/offline/use-my-rack', () => ({
  useMyRack: () => ({
    rack: {
      owner: { handle: 'jo', displayName: 'Jo' },
      visibility: 'link',
      linkKey: 'k',
      finish: 'charcoal',
      hardware: [],
      items: [],
      stopped: [],
    },
    edit: vi.fn(),
    queued: [],
    signInNeeded: false,
  }),
}));
vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(() => new Promise(() => undefined)) }));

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

/** What the server would have loaded for these pages. */
function seeded() {
  const client = new QueryClient();
  const person = { handle: 'bo', displayName: 'Bo', sample: true };
  client.setQueryData(keys.settings, { data: settings });
  client.setQueryData(keys.hidden, { data: { blocked: [person], muted: [person] } });
  const app = { id: 'a', slug: 'jellyfin', name: 'Jellyfin', category: 'media', images: [] };
  client.setQueryData(queries.apps(browserApi, { limit: 60 }).queryKey, {
    data: { items: [app], nextCursor: null },
  } as never);
  return client;
}

/** The page as the server sends it, before any script has run. */
function served(element: ReactNode, path = '/') {
  const router = createMemoryRouter([{ path: '/', element }], { initialEntries: [path] });
  const html = renderToString(
    <QueryClientProvider client={seeded()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return new DOMParser().parseFromString(html, 'text/html');
}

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
    ['who can see the homelab', <VisibilitySection key="v" />],
  ])('%s cannot be changed, so that no click is lost', (_, element) => {
    const fields = [...served(element).querySelectorAll('input')];
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(field.closest('fieldset[disabled]')).not.toBeNull();
  });

  it.each([
    ['sign in', <SignInPage key="in" />],
    ['sign up', <SignUpPage key="up" />],
    ['profile', <ProfileSection key="profile" settings={settings} />],
    ['delete account', <DeleteSection key="delete" handle="ada" onDeleted={() => undefined} />],
    ['hardware', <HardwareStep key="hw" rack={{ hardware: [] } as never} formId="f" onSave={vi.fn()} />],
  ])('%s takes no typing that would then be wiped', (_, element) => {
    const page = served(element);
    const fields = [...page.querySelectorAll('input, textarea')];
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(field.hasAttribute('readonly')).toBe(true);
    for (const list of page.querySelectorAll('select')) expect(list.disabled).toBe(true);
  });

  it.each([
    ['Sign out', <SignOutSection key="out" onSignedOut={() => undefined} />],
    ['Download my data', <DataSection key="data" />],
  ])('“%s” cannot be pressed to no effect', (name, element) => {
    const button = [...served(element).querySelectorAll('button')].find((one) => one.textContent === name);
    expect(button?.disabled).toBe(true);
  });

  it.each([
    ['settings', () => <SettingsPage onLeave={vi.fn()} />, '/'],
    ['first run, apps', () => <WelcomePage />, '/'],
    ['first run, hardware', () => <WelcomePage />, '/?step=2'],
    ['first run, who can see it', () => <WelcomePage />, '/?step=3'],
    ['first run, done', () => <WelcomePage />, '/?step=4'],
  ])('%s has no control that would take a press or a choice and lose it', (_, element, path) => {
    const page = served(element(), path);
    const controls = [...page.querySelectorAll('button, input, select, textarea')];
    expect(controls.length).toBeGreaterThan(0);
    const live = controls.filter((one) => !one.matches('[disabled], [readonly], fieldset[disabled] *'));
    expect(live.map((one) => one.outerHTML.slice(0, 120))).toEqual([]);
  });

  it('says an invite code does not work, in the page itself', () => {
    const page = served(<JoinPage code="NOPE99" failure={404} />);
    expect(page.querySelector('h1')?.textContent).toBe('This invite link doesn’t work');
  });

  it('does not blame the connection for a fault on our side', () => {
    const page = served(<JoinPage code="ABCD1234" failure={500} />);
    expect(page.body.textContent).toContain('That didn’t work on our side.');
    expect(page.body.textContent).not.toContain('Check your connection');
  });
});
