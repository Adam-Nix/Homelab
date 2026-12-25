/** When the code that counts unsent changes never arrives. */
import { screen } from '@testing-library/react';
import { marks } from '~/offline/marks';
import { renderScreen, answer } from '../../../tests/support/screen';
import { EmailLinkPage } from './EmailLinkPage';
import { SignInPage } from './SignInPage';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));
vi.mock('~/offline/private-data', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

beforeEach(() => {
  answer({
    getSession: () => new Promise(() => undefined),
    lookAtEmailLink: () => Promise.resolve({ data: { handle: 'mara', isNew: false } }),
  });
  vi.stubGlobal('PublicKeyCredential', {});
  vi.stubGlobal('navigator', { credentials: { get: vi.fn() }, onLine: true });
  marks.adopt('mara');
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  ['the passkey button', <SignInPage key="in" />, '/sign-in', 'Sign in with a passkey'],
  ['the emailed link', <EmailLinkPage key="link" />, '/email-link?token=t', 'Finish signing in'],
])('says changes may be waiting, and does not lock %s', async (_, page, path, name) => {
  renderScreen(page, { path });
  expect(await screen.findByText(/^Changes may be waiting/)).toBeVisible();
  await vi.waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
});
