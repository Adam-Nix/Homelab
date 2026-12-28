import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { Rack } from '~/api/contract/racks';
import { ApiError, OfflineError, problemTypes } from '~/api/errors';
import { keys } from '~/api/queries';
import { ToastProvider } from '~/components/Toasts';
import { RackActions } from './RackActions';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

const api = Object.fromEntries(
  ['followPerson', 'mutePerson', 'unmutePerson', 'blockPerson', 'unblockPerson', 'createReport'].map(
    (name) => [name, vi.fn(() => Promise.resolve({ data: null }))],
  ),
);

beforeEach(() => vi.mocked(browserApi).mockResolvedValue(api as never));

const rack = (handle: string, { viewer = {}, visibility = 'public' } = {}) =>
  ({
    owner: { handle, displayName: handle === 'ada' ? 'Ada' : 'Bo', sample: true },
    visibility,
    viewer: { isOwner: false, isFollowing: false, isMuted: false, isBlocked: false, ...viewer },
  }) as Rack;

interface Options {
  signedIn?: boolean;
  linkKey?: string;
  search?: string;
}

function Where() {
  const { pathname } = useLocation();
  return pathname.startsWith('/compare/') ? <p>at {pathname}</p> : null;
}

function show(first: Rack, { signedIn = true, linkKey, search = '' }: Options = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const person = signedIn ? { handle: 'me', displayName: 'Me' } : null;
  client.setQueryData(keys.session, { data: { person, role: signedIn ? 'member' : 'visitor' } });
  const around = (shown: Rack) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/@${shown.owner.handle}${search}`]}>
        <Where />
        <ToastProvider>
          <RackActions rack={shown} linkKey={linkKey} />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(around(first));
  return { moveTo: (next: Rack) => view.rerender(around(next)) };
}

// jsdom has no popovers, so the menu's buttons are always reachable here.
const button = (name: string) => screen.getByRole('button', { name, hidden: true });
beforeAll(() => {
  HTMLElement.prototype.hidePopover = () => undefined;
});

it('gives a visitor a link to sign in rather than a button that fails', () => {
  show(rack('ada'), { signedIn: false });
  expect(screen.getByRole('link', { name: 'Follow' })).toHaveAttribute(
    'href',
    '/sign-in?next=%2F%40ada&why=follow',
  );
  // Signing in comes back to this rack, asking for the comparison.
  expect(screen.getByRole('link', { name: 'Compare with mine' })).toHaveAttribute(
    'href',
    '/sign-in?next=%2F%40ada%3Fcompare&why=compare',
  );
});

it('goes on to the comparison after signing in from that link', async () => {
  show(rack('ada'), { search: '?compare' });
  expect(await screen.findByText('at /compare/me/ada')).toBeInTheDocument();
});

it('stays on a rack that cannot be compared', () => {
  show(rack('ada', { visibility: 'link' }), { search: '?compare' });
  expect(screen.queryByText(/^at /)).not.toBeInTheDocument();
});

it.each([
  ['a link-only homelab', { visibility: 'link' }],
  ['someone you blocked', { viewer: { isBlocked: true } }],
  ['your own homelab', { viewer: { isOwner: true } }],
])('offers no following or comparing on %s', (_, options) => {
  show(rack('ada', options));
  expect(screen.queryByRole('button', { name: /^Follow/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Compare with mine' })).not.toBeInTheDocument();
});

it('says Following by name alone, with no pressed state', () => {
  show(rack('ada', { viewer: { isFollowing: true } }));
  expect(button('Following')).not.toHaveAttribute('aria-pressed');
});

it('undoes a mute for the person muted, even after moving to another rack', async () => {
  const { moveTo } = show(rack('ada'));
  await userEvent.click(button('Mute'));
  expect(await screen.findByText(/Ada is muted/)).toBeInTheDocument();
  moveTo(rack('bo'));
  await userEvent.click(button('Undo'));
  await waitFor(() => expect(api.unmutePerson).toHaveBeenCalledWith({ params: { handle: 'ada' } }));
});

it('says so in words when a change does not go through', async () => {
  api.followPerson?.mockRejectedValueOnce(new Error('no'));
  show(rack('ada'));
  await userEvent.click(button('Follow'));
  expect(await screen.findByText(/That didn’t go through/)).toBeInTheDocument();
});

it('sends the private link’s key with a report', async () => {
  show(rack('ada', { visibility: 'link' }), { linkKey: 'secret-key' });
  await userEvent.click(button('Report'));
  await userEvent.click(await screen.findByRole('radio', { name: 'It’s spam' }));
  await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
  await waitFor(() =>
    expect(api.createReport).toHaveBeenCalledWith({
      body: { handle: 'ada', key: 'secret-key', reason: 'spam', detail: '' },
    }),
  );
});

it('says why a report with a password in it is refused, beside the field', async () => {
  api.createReport?.mockRejectedValueOnce(
    new ApiError({ type: problemTypes.looksSecret, title: 'No', status: 422 }),
  );
  show(rack('ada'));
  await userEvent.click(button('Report'));
  const detail = await screen.findByRole('textbox', { name: /Anything that would help/ }, { timeout: 5000 });
  await userEvent.click(screen.getByRole('radio', { name: 'It’s spam' }));
  await userEvent.type(detail, 'password=hunter22');
  await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
  expect(await screen.findByText(/has a key or a password in it/)).toBeInTheDocument();
  expect(screen.queryByText(/try again/)).not.toBeInTheDocument();
  await waitFor(() => expect(detail).toHaveFocus());
  expect(detail).toHaveAttribute('aria-invalid', 'true');
  await userEvent.type(detail, 'x');
  expect(screen.queryByText(/has a key or a password in it/)).not.toBeInTheDocument();
});

it('sends no report until a reason is chosen', async () => {
  show(rack('ada'));
  await userEvent.click(button('Report'));
  const send = await screen.findByRole('button', { name: 'Send report' });
  for (const one of screen.getAllByRole('radio')) expect(one).not.toBeChecked();
  await userEvent.click(send);
  expect(api.createReport).not.toHaveBeenCalled();
  expect(screen.getByRole('group', { name: 'What’s wrong?' })).toHaveAccessibleDescription(
    'Choose a reason.',
  );
  expect(screen.getAllByRole('radio')[0]).toHaveFocus();
  await userEvent.click(screen.getByRole('radio', { name: 'Something else' }));
  expect(screen.queryByText('Choose a reason.')).not.toBeInTheDocument();
});

describe('undoing a block', () => {
  beforeEach(() => vi.clearAllMocks());

  const blockThenUndo = async (isFollowing: boolean) => {
    show(rack('ada', { viewer: { isFollowing } }));
    await userEvent.click(button('Block'));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await screen.findByText('Ada is no longer blocked');
  };

  it('follows again someone you followed', async () => {
    await blockThenUndo(true);
    expect(api.followPerson).toHaveBeenCalledWith({ params: { handle: 'ada' } });
  });

  it('follows nobody you were not following', async () => {
    await blockThenUndo(false);
    expect(api.unblockPerson).toHaveBeenCalled();
    expect(api.followPerson).not.toHaveBeenCalled();
  });
});

it.each([
  ['Follow', 'followPerson'],
  ['Mute', 'mutePerson'],
  ['Block', 'blockPerson'],
])('%s says so when you are offline', async (name, call) => {
  api[call]?.mockRejectedValueOnce(new OfflineError());
  show(rack('ada'));
  await userEvent.click(button(name));
  expect(await screen.findByText(/^You’re offline\./)).toBeInTheDocument();
});

describe('after the session has ended', () => {
  const ended = new ApiError({ type: 'about:blank', title: 'No', status: 401 });
  const wayBack = async () => {
    expect(await screen.findByText(/You’ve been signed out/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in', hidden: true })).toBeInTheDocument();
    expect(screen.queryByText(/go through/)).not.toBeInTheDocument();
  };

  it.each([
    ['Follow', 'followPerson'],
    ['Mute', 'mutePerson'],
    ['Block', 'blockPerson'],
  ])('%s offers the way back in', async (name, call) => {
    api[call]?.mockRejectedValueOnce(ended);
    show(rack('ada'));
    await userEvent.click(button(name));
    await wayBack();
  });

  it('so does a report', async () => {
    api.createReport?.mockRejectedValueOnce(ended);
    show(rack('ada'));
    await userEvent.click(button('Report'));
    await userEvent.click(await screen.findByRole('radio', { name: 'It’s spam' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    await wayBack();
  });
});
