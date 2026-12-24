import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '~/api/errors';
import { answer, renderScreen } from '../../../tests/support/screen';
import { SignInSection } from './SignInSection';

vi.mock('~/api/browser-client', () => ({ browserApi: vi.fn(), setRequestSession: vi.fn() }));

const settings = { handle: 'ada', displayName: 'Ada', email: null, passkeys: 1 } as Parameters<
  typeof SignInSection
>[0]['settings'];
const taken = () => Promise.reject(new ApiError({ type: '/problems/taken', title: 'Taken', status: 409 }));

afterEach(() => vi.unstubAllGlobals());

it('says the session has ended when that is why a passkey was refused', async () => {
  vi.stubGlobal('PublicKeyCredential', {});
  vi.stubGlobal('navigator', { credentials: {} });
  answer({
    passkeyRegisterOptions: taken,
    getSession: () => Promise.resolve({ data: { person: null } }),
  });
  const user = userEvent.setup();
  renderScreen(<SignInSection settings={settings} />);
  await user.click(screen.getByRole('button', { name: /Add a passkey/ }));
  expect(await screen.findByText(/You’ve been signed out/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible();
});
