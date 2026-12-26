import { QueryClient, useQuery } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Settings } from '~/api/contract/account';
import { ApiError, OfflineError } from '~/api/errors';
import { keys } from '~/api/queries';
import { clearPrivateData, countWaiting } from '~/offline/private-data';
import { readDraft, saveDraft } from '../draft/draft-rack';
import { answer, renderScreen } from '../../../tests/support/screen';
import { DataSection } from './DataSection';
import { Leaving } from './Leaving';
import { NotificationsSection } from './NotificationsSection';
import { ProfileSection } from './ProfileSection';
import { SignOutElsewhere } from './SignOutElsewhere';
import { SignOutSection } from './SignOutSection';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));
vi.mock('~/offline/private-data', () => ({
  countWaiting: vi.fn(() => Promise.resolve(0)),
  clearPrivateData: vi.fn(() => Promise.resolve(true)),
}));

const settings: Settings = {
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

function Notifications() {
  const { data } = useQuery<{ data: Settings }>({ queryKey: keys.settings, enabled: false });
  return data ? <NotificationsSection settings={data.data} /> : null;
}

const box = (name: RegExp) => screen.getByRole('checkbox', { name });
const copies = /copies an app/;
const follows = /follows you/;

/** Gives an answer and lets the page take it in. */
const settle = (give: () => void) =>
  act(() => {
    give();
    return Promise.resolve();
  });

/** A service whose answers are given by hand, in order. */
function slowService() {
  const waiting: { resolve: (v: unknown) => void; reject: (e: Error) => void }[] = [];
  const editSettings = vi.fn(() => new Promise((resolve, reject) => waiting.push({ resolve, reject })));
  answer({ editSettings, getSettings: () => new Promise(() => undefined) });
  const client = new QueryClient();
  client.setQueryData(keys.settings, { data: settings });
  renderScreen(<Notifications />, { client });
  return { editSettings, waiting, user: userEvent.setup() };
}

const saved = (notifications: Partial<Settings['notifications']>) => ({
  data: { ...settings, notifications: { ...settings.notifications, ...notifications } },
});

describe('two quick notification changes', () => {
  it('are sent in turn, and neither box flicks back', async () => {
    const { editSettings, waiting, user } = slowService();
    await user.click(box(copies));
    await user.click(box(follows));
    expect(editSettings).toHaveBeenCalledTimes(1);
    await settle(() => waiting[0]?.resolve(saved({ copied: false })));
    // The first answer knows nothing of the second change.
    expect(box(follows)).not.toBeChecked();
    await vi.waitFor(() => expect(editSettings).toHaveBeenCalledTimes(2));
    await settle(() => waiting[1]?.resolve(saved({ copied: false, followed: false })));
    expect(box(copies)).not.toBeChecked();
    expect(box(follows)).not.toBeChecked();
  });

  it('puts back only the one that failed, and says so', async () => {
    const { editSettings, waiting, user } = slowService();
    await user.click(box(copies));
    await user.click(box(follows));
    await settle(() => waiting[0]?.reject(new OfflineError('gone')));
    expect(box(copies)).toBeChecked();
    expect(box(follows)).not.toBeChecked();
    expect(screen.getByText(/^You’re offline/)).toBeVisible();
    await vi.waitFor(() => expect(editSettings).toHaveBeenCalledTimes(2));
  });
});

describe('profile', () => {
  it('stops saying “Saved” once the name is being changed again', async () => {
    answer({ editSettings: () => Promise.resolve({ data: settings }) });
    renderScreen(<ProfileSection settings={settings} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Saved.')).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: 'Display name' }), 'm');
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
  });
});

describe('a session that has ended', () => {
  it('comes with a link to sign in and come back', async () => {
    const ended = new ApiError({ type: '/problems/sign-in-required', title: 'Sign in', status: 401 });
    answer({ exportAccount: () => Promise.reject(ended) });
    renderScreen(<DataSection />, { path: '/settings' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Download my data' }));
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in?next=%2Fsettings',
    );
  });
});

describe('signing out', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps focus on a button through the warning and back', async () => {
    vi.mocked(countWaiting).mockResolvedValue(3);
    renderScreen(<SignOutSection onSignedOut={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('alert')).toHaveTextContent('3 changes haven’t been sent yet');
    expect(screen.getByRole('button', { name: 'Stay signed in' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Stay signed in' }));
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveFocus();
  });

  it('touches nothing on the device when the service cannot be reached', async () => {
    vi.mocked(countWaiting).mockResolvedValue(0);
    answer({ signOut: () => Promise.reject(new OfflineError('gone')) });
    const onSignedOut = vi.fn();
    renderScreen(<SignOutSection onSignedOut={onSignedOut} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText(/^You’re offline/)).toBeVisible();
    expect(onSignedOut).not.toHaveBeenCalled();
    expect(clearPrivateData).not.toHaveBeenCalled();
  });

  it('leaves no draft for whoever uses this browser next', async () => {
    saveDraft({ finish: 'charcoal', items: [] });
    renderScreen(<Leaving why="signed-out" />);
    await vi.waitFor(() => expect(readDraft()).toBeNull());
  });

  it('says when something could not be removed, and tries again', async () => {
    vi.mocked(clearPrivateData).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderScreen(<Leaving why="deleted" />);
    const kept = await screen.findByRole('heading', { name: 'Some of your data is still on this device' });
    // Focus comes just after the heading does.
    await waitFor(() => expect(kept).toHaveFocus());
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    const done = await screen.findByRole('heading', { name: 'Your account is deleted' });
    await waitFor(() => expect(done).toHaveFocus());
    expect(document.title).toMatch(/^Your account is deleted · /);
  });
});

describe('signing out everywhere else', () => {
  it('asks first, says what goes with it, and can be left alone', async () => {
    const signOutElsewhere = vi.fn(() => Promise.resolve({ data: { ...settings, passkeys: 1 } }));
    answer({ signOutElsewhere });
    const user = userEvent.setup();
    const { client } = renderScreen(<SignOutElsewhere hasEmail />);
    const press = (name: string) => user.click(screen.getByRole('button', { name }));

    await press('Sign out everywhere else');
    expect(screen.getByText(/also removes your passkeys/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Leave them signed in' })).toHaveFocus();
    await press('Leave them signed in');
    expect(signOutElsewhere).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sign out everywhere else' })).toHaveFocus();

    await press('Sign out everywhere else');
    await press('Sign out everywhere else');
    expect(await screen.findByText('Every other device is signed out.')).toBeVisible();
    expect(client.getQueryData(keys.settings)).toMatchObject({ data: { passkeys: 1 } });
  });

  it('can no longer be called off once it is on its way', async () => {
    answer({ signOutElsewhere: () => new Promise(() => undefined) });
    const user = userEvent.setup();
    renderScreen(<SignOutElsewhere hasEmail />);
    const button = () => screen.getByRole('button', { name: 'Sign out everywhere else' });
    await user.click(button());
    await user.click(button());
    const stay = screen.getByRole('button', { name: 'Leave them signed in' });
    await vi.waitFor(() => expect(stay).toHaveAttribute('aria-disabled', 'true'));
    await user.click(stay);
    expect(stay).toBeVisible();
  });
});
