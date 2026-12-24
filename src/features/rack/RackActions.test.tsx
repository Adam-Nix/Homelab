import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { browserApi } from '~/api/browser-client';
import type { Rack } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { ToastProvider } from '~/components/Toasts';
import { RackActions } from './RackActions';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

const api = Object.fromEntries(
  ['followPerson', 'mutePerson', 'unmutePerson', 'createReport'].map((name) => [
    name,
    vi.fn(() => Promise.resolve({ data: null })),
  ]),
);

beforeEach(() => vi.mocked(browserApi).mockResolvedValue(api as never));

const rack = (handle: string, { viewer = {}, visibility = 'public' } = {}) =>
  ({
    owner: { handle, displayName: handle === 'ada' ? 'Ada' : 'Bo', sample: true },
    visibility,
    viewer: { isOwner: false, isFollowing: false, isMuted: false, isBlocked: false, ...viewer },
  }) as Rack;

function show(first: Rack, { signedIn = true, linkKey }: { signedIn?: boolean; linkKey?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const person = signedIn ? { handle: 'me', displayName: 'Me' } : null;
  client.setQueryData(keys.session, { data: { person, role: signedIn ? 'member' : 'visitor' } });
  const around = (shown: Rack) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/@${shown.owner.handle}`]}>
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
  expect(screen.getByRole('link', { name: 'Follow' })).toHaveAttribute('href', '/sign-in?next=%2F%40ada');
  expect(screen.queryByRole('link', { name: 'Compare with mine' })).not.toBeInTheDocument();
});

it.each([
  ['a link-only rack', { visibility: 'link' }],
  ['someone you blocked', { viewer: { isBlocked: true } }],
  ['your own rack', { viewer: { isOwner: true } }],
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
  await userEvent.click(await screen.findByRole('button', { name: 'Send report' }));
  await waitFor(() =>
    expect(api.createReport).toHaveBeenCalledWith({
      body: { handle: 'ada', key: 'secret-key', reason: 'private-information', detail: '' },
    }),
  );
});
