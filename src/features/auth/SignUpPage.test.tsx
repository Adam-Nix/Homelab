import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { browserApi } from '~/api/browser-client';
import { SignUpPage } from './SignUpPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));

const visitor = { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };
const sendEmailLink = vi.fn(() =>
  Promise.resolve({ data: { expiresAt: '2030-01-01T10:15:00Z', mailed: true } }),
);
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

  it('says that the practice rack comes along, when there is one', async () => {
    const app = (id: string) => ({
      app: { id, slug: id, name: id, summary: '', category: 'media', cable: 'blue', caution: null },
      note: '',
    });
    localStorage.setItem('draft-rack', JSON.stringify({ items: [app('a'), app('b')], finish: 'charcoal' }));
    open();
    expect(await screen.findByText('The 2 apps in your practice homelab come with you.')).toBeVisible();
    localStorage.clear();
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

  it('counts a handle its own check finds taken after the press', async () => {
    const user = open();
    await user.type(name(), 'Mara');
    // Pressed before the check has answered, so the press itself finds only the address wanting.
    await user.click(submit());
    expect(await screen.findByText('Check 2 things')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Someone already has that handle.');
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

  it('holds a name that looks private until told to keep it', async () => {
    const user = open();
    await user.type(name(), 'box 192.168.1.10');
    await user.clear(handle());
    await user.type(handle(), 'jo');
    await user.type(email(), 'jo@example.com');
    await user.click(submit());
    expect(name()).toHaveAccessibleDescription(/Not saved yet/);
    expect(sendEmailLink).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(sendEmailLink).toHaveBeenCalledWith({
      body: {
        email: 'jo@example.com',
        signUp: { displayName: 'box 192.168.1.10', handle: 'jo', acceptPrivacyWarning: true },
      },
    });
  });

  it('never sends a name with a key in it', async () => {
    const user = open();
    await user.type(name(), 'ghp_abcdefghij0123456789');
    await user.clear(handle());
    await user.type(handle(), 'jo');
    await user.type(email(), 'jo@example.com');
    await user.click(submit());
    expect(name()).toHaveAccessibleDescription(/can’t be saved/);
    expect(screen.queryByRole('button', { name: 'Save anyway' })).not.toBeInTheDocument();
    expect(sendEmailLink).not.toHaveBeenCalled();
  });

  it('leaves the reading of errors to the summary that takes focus', async () => {
    const user = open();
    await user.click(submit());
    expect(screen.getByRole('alert')).toHaveFocus();
    for (const field of [name(), handle(), email()]) {
      const message = field.parentElement?.querySelector('[aria-live]');
      expect(message).toHaveTextContent(/./);
      expect(message).toHaveAttribute('aria-live', 'off');
    }
  });

  it('still reads out a problem found while typing', async () => {
    const user = open();
    await user.type(name(), 'Mara');
    const taken = await screen.findByText('Someone already has that handle. Choose another.');
    expect(taken.closest('[aria-live]')).toHaveAttribute('aria-live', 'polite');
  });

  it('saves anyway to the address in the field now, once it is a good one', async () => {
    const user = open();
    await user.type(name(), 'box 192.168.1.10');
    await user.clear(handle());
    await user.type(handle(), 'jo');
    await user.type(email(), 'jo@example.com');
    await user.click(submit());
    await user.clear(email());
    await user.type(email(), 'nonsense');
    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(sendEmailLink).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an email address');
    await user.clear(email());
    await user.type(email(), 'other@example.com');
    await user.click(submit());
    await user.clear(email());
    await user.type(email(), 'last@example.com');
    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(sendEmailLink).toHaveBeenCalledWith(
      expect.objectContaining({ body: expect.objectContaining({ email: 'last@example.com' }) as unknown }),
    );
  });
});
