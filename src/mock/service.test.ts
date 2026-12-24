// The default jsdom environment: the shared test setup needs `window`.
import { ApiError, MalformedResponseError, OfflineError } from '~/api/errors';
import { endpoints } from '~/api/contract/endpoints';
import { checkText } from '~/privacy/guard';
import { routes } from './routes';
import { answerFromMock } from './service.server';
import { resetMock, store } from './store';
import { ORIGIN, browser } from './test-browser';

beforeEach(() => {
  vi.stubEnv('MOCK_DELAY', '0');
  resetMock();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function refusal(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof ApiError)) throw new Error(`Expected a refusal, got ${String(error)}`);
  return error.problem;
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  answerFromMock(new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body: JSON.stringify(body) }));

describe('display names', () => {
  const problem = async (path: string, body: object) => {
    const reply = await post(path, body, { origin: ORIGIN });
    return ((await reply.json()) as { type?: string }).type;
  };

  it.each([
    ['/v1/auth/passkeys/register/options', (who: object) => ({ handle: 'jo', ...who })],
    [
      '/v1/auth/email-links',
      (who: object) => ({ email: 'jo@example.com', signUp: { handle: 'jo', ...who } }),
    ],
  ])('are screened at sign-up by %s', async (path, body) => {
    const private_ = { displayName: 'box 192.168.1.10' };
    expect(await problem(path, body(private_))).toBe('/problems/looks-private');
    expect(await problem(path, body({ ...private_, acceptPrivacyWarning: true }))).toBeUndefined();
    const key = { displayName: 'ghp_abcdefghij0123456789', acceptPrivacyWarning: true };
    expect(await problem(path, body(key))).toBe('/problems/looks-secret');
  });

  it('are not screened again for a passkey added by the person who has the name', async () => {
    const me = browser();
    await me.seeded('ada');
    await me.api.editSettings({ body: { displayName: 'nas.local', acceptPrivacyWarning: true } });
    const own = { handle: 'ada', displayName: 'nas.local' };
    await expect(me.api.passkeyRegisterOptions({ body: own })).resolves.toBeDefined();
    const other = { handle: 'ada', displayName: 'box.local' };
    const held = await refusal(me.api.passkeyRegisterOptions({ body: other }));
    expect(held.type).toBe('/problems/looks-private');
  });

  it('are screened when changed', async () => {
    const me = browser();
    await me.seeded('ada');
    const held = await refusal(me.api.editSettings({ body: { displayName: 'nas.local' } }));
    expect(held.type).toBe('/problems/looks-private');
  });
});

describe('the table of operations', () => {
  it('has exactly one handler for every operation', () => {
    expect(routes.map((route) => route.operation).sort()).toEqual(Object.keys(endpoints).sort());
  });

  it('answers 404 for an unknown path and 405 for a wrong method', async () => {
    expect((await browser().raw('/v1/nothing')).status).toBe(404);
    const wrong = await browser().raw('/v1/session', { method: 'PUT' });
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get('Allow')).toBe('GET, DELETE');
    expect(wrong.headers.get('Content-Type')).toBe('application/problem+json');
  });

  it('leaves racks with no apps out of explore', async () => {
    const me = browser();
    await me.seeded('ada');
    const bo = store().people.get('bo');
    if (!bo) throw new Error('Bo is not in the sample.');
    const found = async () =>
      (await me.api.exploreRacks({ query: { q: bo.handle } })).data.items.map((one) => one.owner.handle);
    bo.rack.items = [];
    expect(await found()).not.toContain('bo');
  });

  it('gives contract-shaped replies across the whole sample', async () => {
    const me = browser();
    await me.seeded('ada');
    const { api } = me;
    const everyone = [...store().people.values()].filter((person) => person.rack.visibility === 'public');
    for (const person of everyone) await api.getRack({ params: { handle: person.handle } });
    for (const app of store().catalogue) await api.getApp({ params: { slug: app.slug } });
    await api.compareRacks({ params: { handle: 'ada', other: 'mara' } });
    await api.listApps({ query: { q: 'a', limit: 60 } });
    await api.exploreRacks({ query: { app: 'jellyfin', size: 'medium', purpose: 'media', q: 'a' } });
    await api.getMyRack();
    await api.listWants();
    await api.getFollowing();
    await api.getRoundup();
    await api.listNotifications();
    await api.getSettings();
    await api.getHiddenPeople();
    await api.exportAccount();
    await api.getInvite();
    await api.getPushKey();
    const { data } = await api.getApp({ params: { slug: 'jellyfin' } });
    expect(data.racks).toMatchObject({ status: 'ok' });
  });

  it('pages through the racks and refuses a made-up cursor', async () => {
    const { api } = browser();
    const first = (await api.exploreRacks({ query: { limit: 3 } })).data;
    const second = (await api.exploreRacks({ query: { limit: 3, cursor: first.nextCursor ?? '' } })).data;
    expect(second.items[0]?.owner.handle).not.toBe(first.items[0]?.owner.handle);
    expect((await refusal(api.exploreRacks({ query: { cursor: 'nonsense' } }))).status).toBe(400);
  });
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

describe('signing in', () => {
  it('signs up and back in by e-mail link, once per link', async () => {
    const me = browser();
    const first = await me.signIn('new@new.test', { handle: 'newbie' });
    expect(first).toMatchObject({ isNew: true, next: '/my-rack', session: { role: 'member' } });
    expect((await me.api.getMyRack()).data).toMatchObject({ visibility: 'public', items: [] });

    const again = browser();
    await again.api.sendEmailLink({ body: { email: 'new@new.test' } });
    const token = (await again.outbox('new@new.test')) ?? '';
    expect((await again.api.openEmailLink({ body: { token } })).data.isNew).toBe(false);
    expect((await refusal(browser().api.openEmailLink({ body: { token } }))).status).toBe(422);
  });

  it('answers the same whether or not the account exists', async () => {
    const { api, outbox } = browser();
    const known = await api.sendEmailLink({ body: { email: 'ada@example.test' } });
    const unknown = await api.sendEmailLink({ body: { email: 'nobody@example.test' } });
    expect(Object.keys(unknown.data)).toEqual(Object.keys(known.data));
    expect(await outbox('ada@example.test')).not.toBeNull();
    expect(await outbox('nobody@example.test')).toBeNull();
  });

  it('expires a link after fifteen minutes', async () => {
    const me = browser();
    await me.api.sendEmailLink({ body: { email: 'ada@example.test' } });
    const token = (await me.outbox('ada@example.test')) ?? '';
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ['Date'] });
    expect((await refusal(me.api.openEmailLink({ body: { token } }))).status).toBe(422);
  });

  it.each(['//evil.test', '/\\evil.test', 'https://evil.test', '/a\nb', 'my-rack'])(
    'never redirects to %j',
    async (next) => {
      expect((await browser().signIn('ada@example.test', undefined, next)).next).toBe('/my-rack');
    },
  );

  it('keeps a path on this site', async () => {
    expect((await browser().signIn('ada@example.test', undefined, '/apps/jellyfin')).next).toBe(
      '/apps/jellyfin',
    );
  });

  it('refuses a taken handle and limits link requests', async () => {
    const { api } = browser();
    const signUp = { handle: 'ada', displayName: 'Another' };
    expect((await refusal(api.sendEmailLink({ body: { email: 'x@new.test', signUp } }))).status).toBe(409);
    for (let index = 0; index < 9; index += 1) await api.sendEmailLink({ body: { email: 'x@new.test' } });
    const limited = await refusal(api.sendEmailLink({ body: { email: 'x@new.test' } }));
    expect(limited).toMatchObject({ status: 429, type: '/problems/too-many-requests' });
    expect(limited.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('sets a careful cookie and clears it on the way out', async () => {
    const me = browser({ 'X-Forwarded-Proto': 'https' });
    await me.seeded('ada');
    const set = me.replies.flatMap((reply) => reply.headers.getSetCookie())[0];
    expect(set).toMatch(/^hl_session=[\w-]{40,}; HttpOnly; SameSite=Lax; Path=\/; Max-Age=2592000; Secure$/);
    await me.api.signOut();
    expect(me.cookies.size).toBe(0);
    expect((await me.api.getSession()).data).toMatchObject({ role: 'visitor', csrfToken: '' });
  });

  it('registers and uses a passkey, with each challenge working once', async () => {
    const me = browser();
    const credential = (type: string, challenge: unknown, origin = ORIGIN) => ({
      id: 'credential-1',
      response: {
        clientDataJSON: Buffer.from(JSON.stringify({ type, challenge, origin })).toString('base64url'),
      },
    });
    const register = (
      await me.api.passkeyRegisterOptions({ body: { handle: 'keyed', displayName: 'Keyed' } })
    ).data;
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

  it('rewards an invitation', async () => {
    const host = browser();
    await host.join('host');
    const { code } = (await host.api.getInvite()).data;
    const ifMatch = await host.etag();
    expect((await refusal(host.api.editRack({ body: { finish: 'oxide' }, ifMatch }))).status).toBe(403);
    expect((await browser().api.previewInvite({ params: { code } })).data.from.handle).toBe('host');
    await browser().signIn('guest@new.test', { handle: 'guest', inviteCode: code });
    expect((await host.api.getInvite()).data).toMatchObject({ joined: 1, finishesUnlocked: true });
    expect((await host.api.listNotifications()).data.items[0]?.kind).toBe('invite-used');
    expect((await host.api.editRack({ body: { finish: 'oxide' }, ifMatch })).data.finish).toBe('oxide');
  });
});

describe('who may do what', () => {
  it('refuses a change without the CSRF token or from another site', async () => {
    const me = browser();
    await me.seeded('ada');
    me.setCsrf('wrong');
    expect((await refusal(me.api.followApp({ params: { slug: 'immich' } }))).status).toBe(403);
    const foreign: Record<string, string>[] = [
      { 'Sec-Fetch-Site': 'cross-site' },
      { Origin: 'https://evil.test' },
    ];
    for (const headers of foreign) {
      const response = await post('/v1/auth/email-links', { email: 'a@new.test' }, headers);
      expect(response.status).toBe(403);
    }
    const own = await post('/v1/auth/email-links', { email: 'a@new.test' }, { Origin: ORIGIN });
    expect(own.status).toBe(202);
  });

  it('asks visitors to sign in and keeps members out of moderation', async () => {
    expect((await refusal(browser().api.getMyRack())).status).toBe(401);
    const me = browser();
    await me.seeded('ada');
    expect((await refusal(me.api.listReports())).status).toBe(403);
  });

  it('lets a moderator work through the reports', async () => {
    const mod = browser();
    await mod.seeded('rowan');
    const open = (await mod.api.listReports()).data.items;
    expect(open.filter((report) => report.status === 'open')).toHaveLength(4);
    const [first, second] = open;
    if (!first || !second) throw new Error('No reports were seeded.');
    const cleared = await mod.api.decideReport({ params: { id: first.id }, body: { action: 'clear-note' } });
    expect(cleared.data).toMatchObject({ status: 'actioned', text: '' });
    expect(
      (await refusal(mod.api.decideReport({ params: { id: first.id }, body: { action: 'dismiss' } }))).status,
    ).toBe(409);
    await mod.api.decideReport({ params: { id: second.id }, body: { action: 'hide-rack' } });
    const hidden = { params: { handle: second.about.handle } };
    expect((await refusal(browser().api.getRack(hidden))).status).toBe(404);
  });

  it('tells the owner of a hidden rack, and nobody else', async () => {
    const [owner, other, mod] = [browser(), browser(), browser()];
    await owner.seeded('bo');
    await other.seeded('ada');
    const before = await owner.api.getMyRack();
    expect(before.data.hidden).toBe(false);
    await other.api.createReport({ body: { handle: 'bo', reason: 'spam' } });
    await mod.seeded('rowan');
    const report = (await mod.api.listReports()).data.items.find((one) => one.about.handle === 'bo');
    await mod.api.decideReport({ params: { id: report?.id ?? '' }, body: { action: 'hide-rack' } });

    const after = await owner.api.getMyRack();
    expect(after.data.hidden).toBe(true);
    // A copy saved before the decision must not pass for this one.
    expect(after.etag).not.toBe(before.etag);
    expect((await owner.api.getRack({ params: { handle: 'bo' } })).data.hidden).toBe(true);

    for (const someone of [other, mod, browser()]) {
      expect((await refusal(someone.api.getRack({ params: { handle: 'bo' } }))).status).toBe(404);
    }
    const theirs = await other.api.getRack({ params: { handle: 'mara' } });
    expect(theirs.data).not.toHaveProperty('hidden');
  });

  it('says so when the reported app has left the rack since', async () => {
    const owner = browser();
    await owner.join('mover');
    const added = await owner.add('jellyfin', { note: 'Rude words.' });
    await owner.api.editRack({ body: { visibility: 'public' }, ifMatch: await owner.etag() });
    const itemId = added.data.items[0]?.id ?? '';
    const reporter = browser();
    await reporter.join('witness');
    await reporter.api.createReport({ body: { handle: 'mover', itemId, reason: 'abuse' } });
    const mod = browser();
    await mod.seeded('rowan');
    const find = async () =>
      (await mod.api.listReports()).data.items.find((report) => report.about.handle === 'mover');
    expect(await find()).toMatchObject({ appName: 'Jellyfin', text: 'Rude words.' });
    await owner.api.removeItem({ params: { id: itemId }, ifMatch: await owner.etag() });
    const report = await find();
    expect(report).toMatchObject({ appName: 'Jellyfin', text: null });
    const clear = mod.api.decideReport({ params: { id: report?.id ?? '' }, body: { action: 'clear-note' } });
    expect((await refusal(clear)).status).toBe(409);
  });

  it('limits reports to five an hour', async () => {
    const me = browser();
    await me.join('reporter');
    const report = () => me.api.createReport({ body: { handle: 'ada', reason: 'spam' } });
    for (let index = 0; index < 5; index += 1) await report();
    expect((await refusal(report())).status).toBe(429);
  });

  it('gives the same 404 for unknown, private, link-only and blocked racks', async () => {
    const owner = browser();
    await owner.join('shy');
    const viewer = browser();
    await viewer.join('viewer');
    const look = async (handle: string, key?: string) => {
      const response = await viewer.raw(`/v1/racks/${handle}${key ? `?key=${key}` : ''}`);
      const body = (await response.json()) as Record<string, unknown>;
      delete body.reference;
      return { status: response.status, headers: [...response.headers], body };
    };
    const unknown = await look('nobody-here');
    expect(unknown.status).toBe(404);

    await owner.api.editRack({ body: { visibility: 'private' }, ifMatch: await owner.etag() });
    expect(await look('shy')).toEqual(unknown);
    expect((await owner.api.getRack({ params: { handle: 'shy' } })).data.viewer.isOwner).toBe(true);

    const link = await owner.api.editRack({ body: { visibility: 'link' }, ifMatch: await owner.etag() });
    expect(await look('shy')).toEqual(unknown);
    expect(await look('shy', 'guess')).toEqual(unknown);
    const { linkKey } = link.data;
    expect((await look('shy', linkKey)).body).not.toHaveProperty('linkKey');
    expect((await viewer.api.exploreRacks({ query: { q: 'shy' } })).data.items).toEqual([]);
    await owner.api.resetLinkKey({ ifMatch: await owner.etag() });
    expect(await look('shy', linkKey)).toEqual(unknown);

    await owner.api.editRack({ body: { visibility: 'public' }, ifMatch: await owner.etag() });
    expect((await look('shy')).status).toBe(200);
    await viewer.api.followPerson({ params: { handle: 'shy' } });
    await owner.api.blockPerson({ params: { handle: 'viewer' } });
    expect(await look('shy')).toEqual(unknown);
    expect((await viewer.api.getFollowing()).data.people).toEqual([]);
    expect((await refusal(viewer.api.followPerson({ params: { handle: 'shy' } }))).status).toBe(404);
    expect((await viewer.api.exploreRacks({ query: { q: 'shy' } })).data.items).toEqual([]);
  });
});

describe('editing your rack', () => {
  it('needs the current version', async () => {
    const me = browser();
    await me.join('editor');
    const stale = await me.etag();
    await me.add('jellyfin');
    const problem = await refusal(me.api.addItem({ body: { appId: 'app_immich' }, ifMatch: stale }));
    expect(problem).toMatchObject({ status: 412, type: '/problems/rack-changed' });
    expect((await refusal(me.api.resetLinkKey({ ifMatch: '' }))).status).toBe(428);
    expect((await refusal(me.add('jellyfin'))).status).toBe(409);
  });

  it('replays the reply to a repeated key, and refuses the key for anything else', async () => {
    const me = browser();
    await me.join('repeater');
    const ifMatch = await me.etag();
    const options = { idempotencyKey: 'once' };
    const first = await me.api.addItem({ body: { appId: 'app_jellyfin' }, ifMatch }, options);
    const again = await me.api.addItem({ body: { appId: 'app_jellyfin' }, ifMatch }, options);
    expect(again).toEqual(first);
    expect((await me.api.getMyRack()).data.items).toHaveLength(1);
    const other = me.api.addItem({ body: { appId: 'app_immich' }, ifMatch }, options);
    expect((await refusal(other)).status).toBe(422);
    const bare = await me.raw('/v1/me/wants', { method: 'POST', body: '{}' });
    expect(bare.status).toBe(403);
  });

  it('puts new apps on top, credits the source and tells them once', async () => {
    const source = browser();
    await source.join('source');
    await source.add('jellyfin');
    const copier = browser();
    await copier.join('copier');
    await copier.add('immich');
    const added = await copier.add('jellyfin', { creditedTo: 'source' });
    expect(added.data.items[0]).toMatchObject({
      app: { slug: 'jellyfin' },
      creditedTo: { handle: 'source' },
    });
    const second = browser();
    await second.join('second');
    await second.api.addWant({ body: { appId: 'app_jellyfin', from: 'source' } });
    const want = (await second.api.listWants()).data.items[0];
    const installed = await second.api.installWant({ params: { id: want?.id ?? '' } });
    expect(installed.etag).toBeTruthy();
    expect(installed.data.items[0]?.creditedTo?.handle).toBe('source');
    const [note, ...rest] = (await source.api.listNotifications()).data.items;
    expect(rest).toEqual([]);
    expect(note).toMatchObject({ kind: 'copied', app: { slug: 'jellyfin' }, read: false });
    expect(note?.people.map((person) => person.handle)).toEqual(['second', 'copier']);
    await source.api.markNotificationsRead({ body: { upTo: note?.at ?? '' } });
    expect((await source.refreshSession()).unreadNotifications).toBe(0);
  });

  it('puts a removed app back where it was', async () => {
    const me = browser();
    await me.join('undoer');
    await me.add('jellyfin');
    await me.add('immich');
    const before = await me.add('nextcloud');
    const middle = before.data.items[1];
    const removed = await me.api.removeItem({
      params: { id: middle?.id ?? '' },
      ifMatch: before.etag ?? '',
    });
    expect(removed.data.stopped[0]).toMatchObject({ app: { slug: 'immich' }, reason: null });
    expect(removed.data.changes.some((change) => change.kind === 'stopped')).toBe(true);
    const restored = await me.api.restoreStopped({
      params: { id: removed.data.stopped[0]?.id ?? '' },
      ifMatch: removed.etag ?? '',
    });
    expect(restored.data.items).toEqual(before.data.items);
    expect(restored.data.stopped).toEqual([]);
    expect(restored.data.changes.some((change) => change.kind === 'stopped')).toBe(false);
  });

  it('imports all or nothing, and reorders only a true permutation', async () => {
    const me = browser();
    await me.join('importer');
    const custom = { name: 'Shed Monitor', category: 'other' as const };
    const items = [{ appId: 'app_jellyfin' }, { custom }, { appId: 'app_jellyfin' }];
    const imported = await me.api.importItems({ body: { items }, ifMatch: await me.etag() });
    expect(imported.data.items.map((item) => item.app.name)).toEqual(['Jellyfin', 'Shed Monitor']);
    expect(imported.data.items[1]?.app).toMatchObject({ slug: null, summary: '' });
    const bad = [{ appId: 'app_immich' }, { appId: 'app_immich', note: 'password: hunter2' }];
    const problem = await refusal(me.api.importItems({ body: { items: bad }, ifMatch: imported.etag ?? '' }));
    expect(problem.errors?.[0]?.field).toBe('items.1.note');
    const ids = imported.data.items.map((item) => item.id);
    const reorder = me.api.reorderItems({ body: { itemIds: [ids[0] ?? ''] }, ifMatch: imported.etag ?? '' });
    expect((await refusal(reorder)).status).toBe(422);
    const flipped = await me.api.reorderItems({
      body: { itemIds: [...ids].reverse() },
      ifMatch: imported.etag ?? '',
    });
    expect(flipped.data.items.map((item) => item.id)).toEqual([...ids].reverse());
  });

  it('runs the privacy guard without repeating what it found', async () => {
    const me = browser();
    await me.join('careless');
    const bio = 'Find it at nas.local';
    const warned = await refusal(me.api.editSettings({ body: { bio } }));
    expect(warned).toMatchObject({ status: 422, type: '/problems/looks-private' });
    expect(warned.errors?.[0]?.field).toBe('bio');
    expect(JSON.stringify(warned)).not.toContain('nas.local');
    expect((await me.api.editSettings({ body: { bio, acceptPrivacyWarning: true } })).data.bio).toBe(bio);
    const secret = me.api.editSettings({ body: { bio: 'password: hunter2', acceptPrivacyWarning: true } });
    expect((await refusal(secret)).type).toBe('/problems/looks-secret');
  });
});

describe('leaving', () => {
  it('deletes an account everywhere', async () => {
    const goer = browser();
    await goer.join('goer');
    await goer.add('jellyfin');
    const stayer = browser();
    await stayer.join('stayer');
    await stayer.add('jellyfin', { creditedTo: 'goer' });
    await stayer.api.followPerson({ params: { handle: 'goer' } });
    await goer.api.followPerson({ params: { handle: 'stayer' } });
    await stayer.api.createReport({ body: { handle: 'goer', reason: 'spam' } });
    const exported = await goer.api.exportAccount();
    expect(exported.data.rack.items).toHaveLength(1);
    expect(goer.replies.at(-1)?.headers.get('Cache-Control')).toBe('no-store');

    const wrong = goer.api.deleteAccount({ body: { confirmHandle: 'stayer' } });
    expect((await refusal(wrong)).status).toBe(422);
    await goer.api.deleteAccount({ body: { confirmHandle: 'goer' } });
    expect(goer.cookies.size).toBe(0);
    expect((await stayer.api.getMyRack()).data).toMatchObject({ followers: 0 });
    expect((await stayer.api.getMyRack()).data.items[0]?.creditedTo).toBeNull();
    expect((await stayer.api.getFollowing()).data.people).toEqual([]);
    expect((await stayer.api.listNotifications()).data.items).toEqual([]);
    expect((await stayer.api.checkHandle({ params: { handle: 'goer' } })).data.available).toBe(false);
    expect(store().reports.some((report) => report.aboutHandle === 'goer')).toBe(false);
  });
});

describe('an app somebody typed in', () => {
  const custom = { name: 'Attic notes', category: 'media' as const };
  const typed = async () => {
    const [owner, other] = [browser(), browser()];
    await owner.join('typist');
    await other.join('passer');
    const rack = await owner.api.addItem({ body: { custom }, ifMatch: await owner.etag() });
    return { owner, other, id: rack.data.items[0]?.app.id ?? '' };
  };

  it('is theirs alone', async () => {
    const { other, id } = await typed();
    const add = other.api.addItem({ body: { appId: id }, ifMatch: await other.etag() });
    expect((await refusal(add)).status).toBe(422);
    expect((await refusal(other.api.addWant({ body: { appId: id } }))).status).toBe(422);
    await other.add('jellyfin');
    const removed = await other.api.removeItem({
      params: { id: (await other.api.getMyRack()).data.items[0]?.id ?? '' },
      ifMatch: await other.etag(),
    });
    const moved = other.api.editStopped({
      params: { id: removed.data.stopped[0]?.id ?? '' },
      body: { reason: null, movedToAppId: id },
      ifMatch: await other.etag(),
    });
    expect((await refusal(moved)).status).toBe(422);
  });

  it('can be pointed at by its owner', async () => {
    const { owner, id } = await typed();
    await owner.add('jellyfin');
    const before = await owner.api.getMyRack();
    const jellyfin = before.data.items.find((item) => item.app.slug === 'jellyfin');
    const removed = await owner.api.removeItem({
      params: { id: jellyfin?.id ?? '' },
      ifMatch: await owner.etag(),
    });
    const moved = await owner.api.editStopped({
      params: { id: removed.data.stopped[0]?.id ?? '' },
      body: { reason: null, movedToAppId: id },
      ifMatch: await owner.etag(),
    });
    expect(moved.data.stopped[0]?.movedTo?.id).toBe(id);
  });

  it('goes when their account does', async () => {
    const { owner, id } = await typed();
    await owner.api.deleteAccount({ body: { confirmHandle: 'typist' } });
    expect(store().apps.has(id)).toBe(false);
  });
});

describe('putting a removed app back', () => {
  it('keeps its id, so a report still points at it', async () => {
    const [owner, other, mod] = [browser(), browser(), browser()];
    await owner.join('undoer');
    await other.join('passer');
    const added = await owner.add('jellyfin', { note: 'Mine.' });
    const itemId = added.data.items[0]?.id ?? '';
    await other.api.createReport({ body: { handle: 'undoer', itemId, reason: 'abuse' } });
    const removed = await owner.api.removeItem({ params: { id: itemId }, ifMatch: await owner.etag() });
    const back = await owner.api.restoreStopped({
      params: { id: removed.data.stopped[0]?.id ?? '' },
      ifMatch: await owner.etag(),
    });
    expect(back.data.items[0]?.id).toBe(itemId);
    await mod.seeded('rowan');
    const report = (await mod.api.listReports()).data.items.find((one) => one.about.handle === 'undoer');
    expect(report?.text).toBe('Mine.');
  });
});

describe('the handle of a deleted account', () => {
  it('cannot be taken by anybody else', async () => {
    const [goer, other] = [browser(), browser()];
    await goer.join('leaver');
    await goer.api.deleteAccount({ body: { confirmHandle: 'leaver' } });
    expect((await other.api.checkHandle({ params: { handle: 'leaver' } })).data.available).toBe(false);
    const again = { email: 'new@new.test', signUp: { handle: 'leaver', displayName: 'Not them' } };
    expect((await refusal(other.api.sendEmailLink({ body: again }))).status).toBe(409);
    const passkey = { handle: 'leaver', displayName: 'Not them' };
    expect((await refusal(other.api.passkeyRegisterOptions({ body: passkey }))).status).toBe(409);
  });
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

  it('caches only the catalogue list for visitors', async () => {
    const me = browser();
    await me.api.listApps();
    await me.api.getSession();
    await me.api.getRack({ params: { handle: 'ada' } });
    expect(me.replies.map((reply) => reply.headers.get('Cache-Control'))).toEqual([
      'public, max-age=300',
      'private, no-cache',
      'private, no-cache',
    ]);
    for (const reply of me.replies) expect(reply.headers.get('Vary')).toBe('Cookie');
  });
});
