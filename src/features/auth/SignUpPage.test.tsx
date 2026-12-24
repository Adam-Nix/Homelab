import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { SignUpPage } from './SignUpPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));

const visitor = { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };
const sendEmailLink = vi.fn(() => Promise.resolve({ data: { expiresAt: '2030-01-01T10:15:00Z' } }));
const checkHandle = vi.fn(({ params }: { params: { handle: string } }) =>
  Promise.resolve({ data: { handle: params.handle, available: params.handle !== 'mara' } }),
);

function open() {
  // Only the calls this page makes.
  vi.mocked(browserApi).mockResolvedValue({
    sendEmailLink,
    checkHandle,
    getSession: () => Promise.resolve({ data: visitor }),
  } as unknown as Awaited<ReturnType<typeof browserApi>>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={createMemoryRouter([{ path: '/', element: <SignUpPage /> }])} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const name = () => screen.getByRole('textbox', { name: 'Display name' });
const handle = () => screen.getByRole('textbox', { name: 'Handle' });
const email = () => screen.getByRole('textbox', { name: 'Email address' });
const submit = () => screen.getByRole('button', { name: 'Email me a link' });

describe('signing up', () => {
  beforeEach(() => vi.clearAllMocks());

  it('suggests a handle from the name and says when it is free', async () => {
    const user = open();
    await user.type(name(), 'Jo Byrne');
    expect(handle()).toHaveValue('jo-byrne');
    expect(await screen.findByText('@jo-byrne is free.')).toBeVisible();
  });

  it('says when a handle is taken', async () => {
    const user = open();
    await user.type(name(), 'Mara');
    expect(await screen.findByText('Someone already has that handle. Choose another.')).toBeVisible();
  });

  it('sums up what is missing and keeps what was typed', async () => {
    const user = open();
    await user.type(email(), 'nonsense');
    await user.click(submit());
    expect(screen.getByRole('alert')).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Check 3 things');
    expect(email()).toHaveValue('nonsense');
    expect(sendEmailLink).not.toHaveBeenCalled();
  });

  it('sends the name and handle with the email link', async () => {
    const user = open();
    await user.type(name(), 'Jo');
    await user.type(email(), 'jo@example.com');
    await user.click(submit());
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toHaveFocus();
    expect(sendEmailLink).toHaveBeenCalledWith({
      body: { email: 'jo@example.com', signUp: { displayName: 'Jo', handle: 'jo' } },
    });
  });
});
