/** What the sign-in pages do when a part of them never arrives. */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { marks } from '~/offline/marks';
import { answer, renderScreen } from '../../../tests/support/screen';
import { SignInPage } from './SignInPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));
vi.mock('./EmailSent', () => {
  throw new Error('Failed to fetch dynamically imported module');
});
vi.mock('./WaitingWarning', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

const visitor = { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };
const later = { timeout: 3000 };

beforeEach(() => {
  localStorage.clear();
  answer({
    getSession: () => Promise.resolve({ data: visitor }),
    sendEmailLink: () => Promise.resolve({ data: { expiresAt: '2026-01-01T00:15:00Z', mailed: true } }),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('still says where the link was sent, with the way back to the form', async () => {
  const user = userEvent.setup();
  renderScreen(<SignInPage />);
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'jo@example.test');
  await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
  expect(await screen.findByText('jo@example.test', {}, later)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Use a different address' }));
  expect(screen.getByRole('textbox', { name: 'Email address' })).toBeVisible();
});

it('warns in general words and leaves the passkey usable', async () => {
  vi.stubGlobal('PublicKeyCredential', {});
  vi.stubGlobal('navigator', { credentials: { get: vi.fn() }, onLine: true });
  marks.adopt('mara');
  renderScreen(<SignInPage />);
  expect(await screen.findByText(/^Changes may be waiting/, {}, later)).toBeVisible();
  const button = screen.getByRole('button', { name: 'Sign in with a passkey' });
  await vi.waitFor(() => expect(button).toBeEnabled());
});
