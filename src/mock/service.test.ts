// The default jsdom environment: the shared test setup needs `window`.
import { MalformedResponseError, OfflineError } from '~/api/errors';
import { endpoints } from '~/api/contract/endpoints';
import { checkText } from '~/privacy/guard';
import { type TestedService, namingCases, refusal, serviceCases } from '../../tests/service/cases';
import { routes } from './routes';
import { resetMock, store } from './store';
import { ORIGIN, browser, mock } from './test-browser';

beforeEach(() => {
  vi.stubEnv('MOCK_DELAY', '0');
  resetMock();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const rackOf = (handle: string) => {
  const person = store().people.get(handle);
  if (!person) throw new Error(`${handle} is not in the sample.`);
  return person.rack;
};

const tested: TestedService = {
  ...mock,
  linksPerAddress: 10,
  publicHandles: () =>
    Promise.resolve(
      [...store().people.values()].filter((one) => one.rack.visibility === 'public').map((one) => one.handle),
    ),
  emptyRack: (handle) => Promise.resolve(void (rackOf(handle).items = [])),
  hideRack: (handle) => Promise.resolve(void (rackOf(handle).hiddenByModerator = true)),
  followsOf: (handle) => Promise.resolve(store().people.get(handle)?.followsPeople ?? []),
  reportsAbout: (handle) =>
    Promise.resolve(store().reports.filter((report) => report.aboutHandle === handle).length),
  hasApp: (id) => Promise.resolve(store().apps.has(id)),
};

serviceCases(tested);
namingCases(tested);

it('has exactly one handler for every operation', () => {
  expect(routes.map((route) => route.operation).sort()).toEqual(Object.keys(endpoints).sort());
});

describe('the sample text', () => {
  it('passes the privacy guard, so that nobody is warned about an app’s own name', () => {
    const { catalogue, people } = store();
    const texts = [
      ...catalogue.flatMap((app) => [app.name, app.summary, app.description]),
      ...[...people.values()].flatMap((person) => [
        person.bio,
        ...person.rack.items.map((item) => item.note),
        ...person.rack.stopped.map((item) => item.note),
      ]),
    ];
    expect(texts.flatMap((text) => checkText(text))).toEqual([]);
  });
});

it('registers and uses a passkey, with each challenge working once', async () => {
  const me = browser();
  const credential = (type: string, challenge: unknown, origin = ORIGIN) => ({
    id: 'credential-1',
    response: {
      clientDataJSON: Buffer.from(JSON.stringify({ type, challenge, origin })).toString('base64url'),
    },
  });
  const register = (await me.api.passkeyRegisterOptions({ body: { handle: 'keyed', displayName: 'Keyed' } }))
    .data;
  expect(register.publicKey).toMatchObject({ rp: { id: 'rack.test' } });
  const answer = {
    challengeId: register.challengeId,
    credential: credential('webauthn.create', register.publicKey.challenge),
  };
  expect((await me.api.passkeyRegister({ body: answer })).data.isNew).toBe(true);
  await me.refreshSession();
  expect((await me.api.getSettings()).data).toMatchObject({ passkeys: 1, email: null });
  await me.api.signOut();
  me.setCsrf('');
  expect((await refusal(me.api.passkeyRegister({ body: answer }))).status).toBe(422);

  const options = (await me.api.passkeySignInOptions()).data;
  expect(options.publicKey).toMatchObject({ allowCredentials: [] });
  const elsewhere = credential('webauthn.get', options.publicKey.challenge, 'https://evil.test');
  const wrong = { challengeId: options.challengeId, credential: elsewhere };
  expect((await refusal(me.api.passkeySignIn({ body: wrong }))).status).toBe(422);

  const fresh = (await me.api.passkeySignInOptions()).data;
  const right = {
    challengeId: fresh.challengeId,
    credential: credential('webauthn.get', fresh.publicKey.challenge),
  };
  expect((await me.api.passkeySignIn({ body: right })).data.session.person?.handle).toBe('keyed');
});

it('groups the sample history as it groups what happens now', () => {
  for (const person of store().people.values()) {
    const groups = person.notifications.map((one) => `${one.kind} ${one.appId ?? ''} ${one.at}`);
    for (const one of person.notifications) {
      const close = person.notifications.filter(
        (other) =>
          other.kind === one.kind &&
          other.appId === one.appId &&
          Math.abs(Date.parse(other.at) - Date.parse(one.at)) < 7 * 86_400_000,
      );
      expect(close, `${person.handle}: ${groups.join(', ')}`).toHaveLength(1);
    }
  }
});

describe('behaving badly on request', () => {
  const forced = (operation: string, status: number | string) =>
    browser({ Cookie: `mock_force=${JSON.stringify({ operation, status })}` }).api.getPushKey();

  it.each([401, 403, 404, 409, 412, 422, 428, 429, 500, 503])('answers %i', async (status) => {
    expect((await refusal(forced('getPushKey', status))).status).toBe(status);
  });

  it('can be malformed or offline', async () => {
    await expect(forced('*', 'malformed')).rejects.toBeInstanceOf(MalformedResponseError);
    await expect(forced('*', 'offline')).rejects.toBeInstanceOf(OfflineError);
  });

  it('can be slow', async () => {
    vi.useFakeTimers();
    let done = false;
    const call = forced('getPushKey', 'slow').then((result) => {
      done = true;
      return result;
    });
    await vi.advanceTimersByTimeAsync(2900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect((await call).data.publicKey).toBeTruthy();
  });

  it('leaves other operations alone', async () => {
    expect((await forced('getRack', 500)).data.publicKey).toBeTruthy();
  });

  it('waits a little unless told not to', async () => {
    vi.stubEnv('MOCK_DELAY', '1');
    const started = performance.now();
    await browser().api.getPushKey();
    expect(performance.now() - started).toBeGreaterThanOrEqual(75);
  });
});
