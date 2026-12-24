import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { browserApi } from '~/api/browser-client';
import { signInPath, useSession } from './session';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn() }));

function Who() {
  const { person, role } = useSession();
  return <p>{person ? `${person.displayName}, ${role}` : role}</p>;
}

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Who />
    </QueryClientProvider>,
  );

it('is a visitor until the service says otherwise, then whoever it says', async () => {
  const data = { person: { displayName: 'Ada' }, role: 'member' };
  vi.mocked(browserApi).mockResolvedValue({ getSession: () => Promise.resolve({ data }) } as never);
  show();
  expect(screen.getByText('visitor')).toBeInTheDocument();
  expect(await screen.findByText('Ada, member')).toBeInTheDocument();
});

it('stays a visitor when the session cannot be read', async () => {
  vi.mocked(browserApi).mockRejectedValue(new Error('no'));
  show();
  await vi.waitFor(() => expect(browserApi).toHaveBeenCalled());
  expect(screen.getByText('visitor')).toBeInTheDocument();
});

it('keeps the whole address to come back to', () => {
  expect(signInPath('/@ada?app=immich&key=k')).toBe('/sign-in?next=%2F%40ada%3Fapp%3Dimmich%26key%3Dk');
});
