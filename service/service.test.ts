import { readFile } from 'node:fs/promises';
import { type Endpoint, endpoints } from '~/api/contract/endpoints';
import { ORIGIN, browserFor } from '~/mock/test-browser';
import { refusal } from '../tests/service/cases';
import { admin } from './admin';
import { direct, transaction } from './db';
import { countRacks } from './figures';
import { clean, roundupIsDue, runJobs } from './jobs';
import { createMailer } from './mail';
import { migrate } from './migrate';
import { lastWeek } from './roundup';
import { routes } from './routes';
import { networkOf } from './session';
import { authenticator } from './testing/authenticator';
import { startService } from './testing/database';

const { service, services, pool, run, list, outbox, pushed, reset, stop } = await startService();
const browser = (headers?: Record<string, string>) => browserFor(service, headers);
type Browser = ReturnType<typeof browser>;

beforeEach(() => reset(['signIns']));
afterEach(() => vi.useRealTimers());
afterAll(stop);

const DAY = 86_400_000;

describe('the table of operations', () => {
  it('has exactly one handler for every operation', () => {
    expect(routes.map((route) => route.operation).sort()).toEqual(Object.keys(endpoints).sort());
  });

  const all = Object.entries(endpoints) as [string, Endpoint][];
  const personal = all.filter(([, one]) => /^\/(me|moderation|reports)\b/.test(one.path));
  it.each(personal)('%s asks a visitor to sign in', async (_, { method, path }) => {
    const address = `${ORIGIN}/v1${path.replace(/:\w+/g, 'some-thing')}`;
    const request = new Request(address, { method, ...(method === 'GET' ? {} : { body: '{}' }) });
    expect((await service.answer(request)).status).toBe(401);
  });

  it('keeps members out of moderation', async () => {
    const me = browser();
    await me.seeded('ada');
    const [report = ''] = await list('select id from reports');
    const decide = me.api.decideReport({ params: { id: report }, body: { action: 'hide-rack' } });
    expect((await refusal(decide)).status).toBe(403);
    expect(await list(`select id from reports where status <> 'open'`)).toEqual([]);
  });
});

describe('somebody else’s things', () => {
  it('cannot be changed by naming them', async () => {
    const [owner, other] = [browser(), browser()];
    await owner.join('owner');
    await other.join('other');
    await owner.add('jellyfin');
    const rack = await owner.add('immich');
    const [item, gone] = rack.data.items;
    const id = item?.id ?? '';
    const removed = await owner.api.removeItem({ params: { id: gone?.id ?? '' }, ifMatch: rack.etag ?? '' });
    const stopped = removed.data.stopped[0]?.id ?? '';
    await owner.api.addWant({ body: { appId: 'app_forgejo' } });
    const want = (await owner.api.listWants()).data.items[0]?.id ?? '';
    const before = (await owner.api.exportAccount()).data;

    const ifMatch = await other.etag();
    const tries = [
      () => other.api.editItem({ params: { id }, body: { note: 'Not mine.' }, ifMatch }),
      () => other.api.removeItem({ params: { id }, ifMatch }),
      () => other.api.editStopped({ params: { id: stopped }, body: { reason: 'other' }, ifMatch }),
      () => other.api.restoreStopped({ params: { id: stopped }, ifMatch }),
      () => other.api.deleteStopped({ params: { id: stopped }, ifMatch }),
      () => other.api.removeWant({ params: { id: want } }),
      () => other.api.installWant({ params: { id: want } }),
    ];
    for (const attempt of tries) expect((await refusal(attempt())).status).toBe(404);
    const order = other.api.reorderItems({ body: { itemIds: [id] }, ifMatch });
    expect((await refusal(order)).status).toBe(422);
    const after = (await owner.api.exportAccount()).data;
    expect({ ...after, exportedAt: '' }).toEqual({ ...before, exportedAt: '' });
  });
});

describe('two changes at once', () => {
  it('lets only one of two edits of the same version through', async () => {
    const me = browser();
    await me.join('hasty');
    const ifMatch = await me.etag();
    const apps = ['app_jellyfin', 'app_immich', 'app_forgejo', 'app_kopia'];
    const replies = await Promise.allSettled(
      apps.map((appId) => me.api.addItem({ body: { appId }, ifMatch })),
    );
    expect(replies.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    for (const one of replies) {
      if (one.status === 'rejected') expect(one.reason).toMatchObject({ status: 412 });
    }
    expect((await me.api.getMyRack()).data.items).toHaveLength(1);
  });

  it('does a repeated request once, even when both arrive together', async () => {
    const me = browser();
    await me.join('doubled');
    const ifMatch = await me.etag();
    const add = () =>
      me.api.addItem({ body: { appId: 'app_jellyfin' }, ifMatch }, { idempotencyKey: 'the-same' });
    const [first, second] = await Promise.all([add(), add()]);
    expect(second).toEqual(first);
  });

  it('gives a handle to one of two people', async () => {
    const tokens: string[] = [];
    const people = [browser(), browser()];
    for (const [index, one] of people.entries()) {
      const email = `rival${index}@new.test`;
      const signUp = { handle: 'wanted', displayName: 'Wanted' };
      await one.api.sendEmailLink({ body: { email, signUp } });
      tokens.push((await one.outbox(email)) ?? '');
    }
    const replies = await Promise.allSettled(
      people.map((one, index) => one.api.openEmailLink({ body: { token: tokens[index] ?? '' } })),
    );
    expect(replies.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await list(`select email from people where handle = 'wanted'`)).toHaveLength(1);
  });

  it('never leaves somebody following a person who has just blocked them', async () => {
    const [a, b] = [browser(), browser()];
    await a.join('here');
    await b.join('there');
    for (let round = 0; round < 15; round += 1) {
      await Promise.allSettled([
        b.api.followPerson({ params: { handle: 'here' } }),
        a.api.blockPerson({ params: { handle: 'there' } }),
      ]);
      expect(await service.followsOf('there')).toEqual([]);
      await a.api.unblockPerson({ params: { handle: 'there' } });
    }
  });

  it('survives people following and blocking each other all at once', async () => {
    const [a, b] = [browser(), browser()];
    await a.join('here');
    await b.join('there');
    const work = Array.from({ length: 6 }, () => [
      a.api.followPerson({ params: { handle: 'there' } }),
      b.api.followPerson({ params: { handle: 'here' } }),
      a.api.blockPerson({ params: { handle: 'there' } }),
      a.api.unblockPerson({ params: { handle: 'there' } }),
    ]);
    for (const reply of await Promise.allSettled(work.flat())) {
      // Following somebody who has just blocked you is refused. Nothing breaks.
      if (reply.status === 'rejected') expect((reply.reason as { status: number }).status).toBeLessThan(500);
    }
  });
});

describe('the database', () => {
  it('can drop a connection in the middle of a request without ending the service', async () => {
    const lost: unknown[] = [];
    const note = (error: unknown) => void lost.push(error);
    process.on('uncaughtException', note);
    const work = transaction(pool, { readOnly: false }, (db) =>
      db.rows('select pg_terminate_backend(pg_backend_pid())'),
    );
    await expect(work).rejects.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 200));
    process.off('uncaughtException', note);
    expect(lost).toEqual([]);
    expect((await browser().api.getSession()).data.role).toBe('visitor');
  });

  it('puts names from before in order, so that no reply fails over them', async () => {
    const me = browser();
    await me.join('older');
    await me.add('jellyfin');
    const [id = ''] = await list(`select id from people where handle = 'older'`);
    await run(`update people set display_name = E'x\\u202E' where id = $1`, [id]);
    await run(
      `update people set display_name = E'Bo\\r\\n Visit\\u3000me', search = E'bo\\r\\n visit me\\nbo\\n' where handle = 'bo'`,
    );
    await run(
      `insert into apps (id, created_by, name, category, cable, search_name, search)
       values ('own_1', $1, E'\\u202E', 'other', 'grey', '', ''), ('own_2', $1, E'Caf\\u00E9\\n app', 'other', 'grey', E'cafe\\n app', E'cafe\\n app ')`,
      [id],
    );
    await run(
      'insert into wants (id, person_id, app_id, saved_at) values ($2, $1, $2, now()), ($3, $1, $3, now())',
      [id, 'own_1', 'own_2'],
    );
    const sql = await readFile(new URL('./migrations/002-account-safety.sql', import.meta.url), 'utf8');
    await run(sql.slice(sql.indexOf('create function one_line')));

    expect((await me.api.getSettings()).data.displayName).toBe('older');
    expect((await browser().api.getRack({ params: { handle: 'bo' } })).data.owner.displayName).toBe(
      'Bo Visit me',
    );
    expect((await browser().api.exploreRacks({ query: { q: 'visit me' } })).data.items).toHaveLength(1);
    const wants = (await me.api.listWants()).data.items.map((one) => one.app.name);
    expect(wants.sort()).toEqual(['App', 'Café app']);
    // Still found without its accent, so it is not added a second time.
    const same = { custom: { name: 'Cafe app', category: 'other' as const } };
    await me.api.installWant({ params: { id: 'own_2' } });
    const twice = me.api.addItem({ body: same, ifMatch: await me.etag() });
    expect((await refusal(twice)).status).toBe(409);
  });

  it('is left alone by a second start', async () => {
    const before = await list('select name || at from migrations order by name');
    await Promise.all([migrate(pool), migrate(pool)]);
    expect(await list('select name || at from migrations order by name')).toEqual(before);
  });
});

describe('a full rack', () => {
  it('takes no more, whichever way they come', async () => {
    const me = browser();
    await me.join('hoarder');
    const items = Array.from({ length: 99 }, (_, index) => ({
      custom: { name: `Box ${index}`, category: 'other' as const },
    }));
    const added = await me.add('jellyfin');
    const removed = await me.api.removeItem({
      params: { id: added.data.items[0]?.id ?? '' },
      ifMatch: added.etag ?? '',
    });
    await me.api.addWant({ body: { appId: 'app_immich' } });
    for (let batch = 0; batch < 5; batch += 1) {
      const named = items.map(({ custom }) => ({ custom: { ...custom, name: `${custom.name} ${batch}` } }));
      await me.api.importItems({ body: { items: named }, ifMatch: await me.etag() });
    }
    const rest = Array.from({ length: 5 }, (_, index) => ({
      custom: { name: `Last ${index}`, category: 'other' as const },
    }));
    expect(
      (await me.api.importItems({ body: { items: rest }, ifMatch: await me.etag() })).data.items,
    ).toHaveLength(500);
    const want = (await me.api.listWants()).data.items[0]?.id ?? '';
    expect((await refusal(me.api.installWant({ params: { id: want } }))).status).toBe(422);
    const id = removed.data.stopped[0]?.id ?? '';
    expect((await refusal(me.api.restoreStopped({ params: { id }, ifMatch: await me.etag() }))).status).toBe(
      422,
    );
    // Refused means that nothing went.
    expect((await me.api.listWants()).data.items).toHaveLength(1);
    expect((await me.api.getMyRack()).data).toMatchObject({ stopped: [{ id }] });
  });
});

describe('what one person can store', () => {
  it('has an end: the oldest of what they stopped, and their oldest devices, make room', async () => {
    const me = browser();
    await me.join('hoarder');
    const id = (await list(`select id from people where handle = 'hoarder'`))[0];
    await run(
      `insert into apps (id, created_by, name, category, cable, search_name, search)
       select 'own_' || n, $1, 'App ' || n, 'other', 'grey', 'app ' || n, 'app ' || n from generate_series(1, 200) n`,
      [id],
    );
    await run(
      `insert into stopped_items (id, person_id, app_id, stopped_at, old_id, old_index, old_added_at)
       select 'stp_' || n, $1, 'own_' || n, now() - interval '1 day' + n * interval '1 second', 'itm_' || n, 0, now()
         from generate_series(1, 200) n`,
      [id],
    );
    const rack = await me.add('jellyfin');
    const removed = await me.api.removeItem({
      params: { id: rack.data.items[0]?.id ?? '' },
      ifMatch: rack.etag ?? '',
    });
    expect(removed.data.stopped).toHaveLength(200);
    expect(removed.data.stopped[0]?.app.name).toBe('Jellyfin');
    expect(removed.data.stopped.map((one) => one.id)).not.toContain('stp_1');

    for (let n = 0; n <= 20; n += 1) {
      const endpoint = `https://fcm.googleapis.com/fcm/send/${n}`;
      await me.api.subscribePush({ body: { endpoint, keys: { p256dh: 'a', auth: 'b' } } });
    }
    const kept = await list('select endpoint from push_subscriptions');
    expect(kept).toHaveLength(20);
    expect(kept).toContain('https://fcm.googleapis.com/fcm/send/20');

    await run(
      `insert into wants (id, person_id, app_id, saved_at) select 'want_' || n, $1, 'own_' || n, now() from generate_series(1, 200) n`,
      [id],
    );
    await run(
      `insert into apps (id, created_by, name, category, cable, search_name, search)
       select 'own_' || n, $1, 'App ' || n, 'other', 'grey', 'app ' || n, 'app ' || n from generate_series(201, 500) n`,
      [id],
    );
    await run(
      `insert into wants (id, person_id, app_id, saved_at) select 'want_' || n, $1, 'own_' || n, now() from generate_series(201, 500) n`,
      [id],
    );
    expect((await refusal(me.api.addWant({ body: { appId: 'app_immich' } }))).status).toBe(422);
    // One that is there already is no fault.
    expect((await me.api.addWant({ body: { appId: 'own_1' } })).data.items).toHaveLength(500);
  });
});

describe('a repeated request', () => {
  it('no longer names somebody whose rack has closed since', async () => {
    const [me, friend] = [browser(), browser()];
    await friend.join('friend');
    await friend.add('jellyfin');
    await me.join('copier');
    const first = await me.etag();
    const body = { appId: 'app_jellyfin', creditedTo: 'friend' };
    const add = () => me.api.addItem({ body, ifMatch: first }, { idempotencyKey: 'one' });
    const done = await add();
    expect(done.data.items[0]?.creditedTo?.handle).toBe('friend');
    expect(await add()).toEqual(done);
    // A whole rack for every change would soon fill the disk.
    expect(await list('select body from replies')).toEqual(['', '']);
    await friend.api.blockPerson({ params: { handle: 'copier' } });
    // It is still known to be done, so it is not refused or done twice.
    const again = await add();
    expect(again.data.items).toMatchObject([{ id: done.data.items[0]?.id, creditedTo: null }]);
    expect(again.etag).toBe(done.etag);
  });
});

describe('passkeys', () => {
  async function register(me: Browser, handle: string, device = authenticator(ORIGIN)) {
    const { data } = await me.api.passkeyRegisterOptions({ body: { handle, displayName: handle } });
    const credential = device.create(data.publicKey.challenge);
    const reply = await me.api.passkeyRegister({ body: { challengeId: data.challengeId, credential } });
    me.setCsrf(reply.data.session.csrfToken);
    return { device, reply, used: { challengeId: data.challengeId, credential } };
  }

  async function use(me: Browser, device: ReturnType<typeof authenticator>) {
    const { data } = await me.api.passkeySignInOptions();
    const credential = device.use(data.publicKey.challenge);
    const reply = await me.api.passkeySignIn({ body: { challengeId: data.challengeId, credential } });
    me.setCsrf(reply.data.session.csrfToken);
    return reply;
  }

  it('make an account and sign in to it', async () => {
    const me = browser();
    const { device, reply, used } = await register(me, 'keyed');
    expect(reply.data).toMatchObject({ isNew: true, session: { person: { handle: 'keyed' } } });
    expect((await me.api.getSettings()).data).toMatchObject({ passkeys: 1, email: null });
    // The same answer again is worth nothing.
    expect((await refusal(browser().api.passkeyRegister({ body: used }))).status).toBe(422);

    const later = browser();
    const { data } = await later.api.passkeySignInOptions();
    const credential = device.use(data.publicKey.challenge);
    const body = { challengeId: data.challengeId, credential };
    expect((await later.api.passkeySignIn({ body })).data.session.person?.handle).toBe('keyed');
    expect((await refusal(browser().api.passkeySignIn({ body }))).status).toBe(422);
  });

  it('are refused with a wrong signature, from another site, or for another challenge', async () => {
    const { device } = await register(browser(), 'keyed');
    const attempts = [
      (challenge: unknown) => device.use(challenge, { forged: true }),
      (challenge: unknown) => device.use(challenge, { from: 'https://evil.test' }),
      () => device.use('c29tZXRoaW5nLWVsc2U'),
    ];
    for (const attempt of attempts) {
      const me = browser();
      const { data } = await me.api.passkeySignInOptions();
      const answer = { challengeId: data.challengeId, credential: attempt(data.publicKey.challenge) };
      expect((await refusal(me.api.passkeySignIn({ body: answer }))).status).toBe(422);
      // A failed try uses the challenge up as well.
      const right = { ...answer, credential: device.use(data.publicKey.challenge) };
      expect((await refusal(me.api.passkeySignIn({ body: right }))).status).toBe(422);
    }
    expect(await list('select id from passkey_challenges')).toEqual([]);
  });

  it('go when the owner puts an intruder out, but for the one they joined with', async () => {
    const me = browser();
    const { device } = await register(me, 'keyed');
    const { device: intruder } = await register(me, 'keyed');
    const command = ['sign-out', 'keyed'];
    await admin(direct(pool), { port: 0, origins: [ORIGIN], databaseUrl: '', mail: null }, command);
    const signIn = async (one: typeof device) => {
      const visitor = browser();
      return use(visitor, one);
    };
    expect((await signIn(device)).data.session.person?.handle).toBe('keyed');
    expect((await refusal(signIn(intruder))).status).toBe(401);
  });

  it('that an intruder added go when the owner signs out everywhere else', async () => {
    const [me, intruder] = [browser(), browser()];
    const { device } = await register(me, 'keyed');
    // Somebody else at a device the owner had left signed in.
    await use(intruder, device);
    const { device: theirs } = await register(intruder, 'keyed');
    // They cannot shut the owner out: with no e-mail address, the first passkey stays.
    expect((await intruder.api.signOutElsewhere()).data.passkeys).toBe(2);
    expect((await me.api.getSession()).data.role).toBe('visitor');
    await use(me, device);
    expect((await me.api.signOutElsewhere()).data.passkeys).toBe(1);
    expect((await intruder.api.getSession()).data.role).toBe('visitor');
    expect((await refusal(use(browser(), theirs))).status).toBe(401);
    expect((await use(browser(), device)).data.session.person?.handle).toBe('keyed');
  });

  it('are told of by e-mail, and all but the one in use can be put out', async () => {
    const me = browser();
    await me.join('mailed');
    outbox.messages.length = 0;
    const { device: first } = await register(me, 'mailed');
    expect(outbox.messages).toMatchObject([
      { to: 'mailed@new.test', text: expect.stringContaining('/settings#sign-in') as string },
    ]);
    const { device: second } = await register(me, 'mailed');
    expect((await me.api.signOutElsewhere()).data.passkeys).toBe(1);
    expect((await refusal(use(browser(), first))).status).toBe(401);
    expect((await use(browser(), second)).data.session.person?.handle).toBe('mailed');
  });

  it('can be added to an account by whoever is signed in to it, and by nobody else', async () => {
    const me = browser();
    await me.join('mailed');
    const { reply } = await register(me, 'mailed');
    expect(reply.data.isNew).toBe(false);
    expect((await me.api.getSettings()).data).toMatchObject({ passkeys: 1, email: 'mailed@new.test' });
    expect((await refusal(register(browser(), 'mailed'))).status).toBe(409);
  });

  it('run out after five minutes', async () => {
    const { device } = await register(browser(), 'keyed');
    const me = browser();
    const { data } = await me.api.passkeySignInOptions();
    vi.useFakeTimers({ now: Date.now() + 6 * 60_000, toFake: ['Date'] });
    const body = { challengeId: data.challengeId, credential: device.use(data.publicKey.challenge) };
    expect((await refusal(me.api.passkeySignIn({ body }))).status).toBe(422);
  });
});

describe('what is stored', () => {
  it('holds no link or session anyone could use', async () => {
    const me = browser();
    const asked = browser();
    await me.join('careful');
    await asked.api.sendEmailLink({ body: { email: 'careful@new.test' } });
    const secrets = [me.cookies.get('hl_session') ?? '', (await asked.outbox('careful@new.test')) ?? ''];
    const stored = [
      ...(await list('select row_to_json(s)::text from sessions s')),
      ...(await list('select row_to_json(e)::text from email_links e')),
    ].join('\n');
    for (const secret of secrets) {
      expect(secret.length).toBeGreaterThan(40);
      expect(stored).not.toContain(secret);
      expect(stored).not.toContain(Buffer.from(secret).toString('hex'));
    }
  });

  it('is gone with the account, apart from the handle', async () => {
    const me = browser();
    await me.join('leaver');
    await me.add('jellyfin', { note: 'Words of the leaver.' });
    await me.api.addItem({
      body: { custom: { name: 'Leaver box', category: 'other' } },
      ifMatch: await me.etag(),
    });
    await me.api.followPerson({ params: { handle: 'ada' } });
    await me.api.createReport({ body: { handle: 'ada', reason: 'spam', detail: 'Told by the leaver.' } });
    const [id = ''] = await list(`select id from people where handle = 'leaver'`);
    await me.api.deleteAccount({ body: { confirmHandle: 'leaver' } });
    const tables = await list(
      `select tablename from pg_tables where schemaname = 'public' and tablename not in ('retired_handles', 'migrations')`,
    );
    const rows = [];
    for (const table of tables) rows.push(...(await list(`select row_to_json(t)::text from ${table} t`)));
    const left = rows.filter(
      (row) => row.includes(id) || /leaver box|words of the leaver|leaver@/i.test(row),
    );
    expect(left).toEqual([]);
    expect(await list('select handle from retired_handles')).toEqual(['leaver']);
  });

  it('refuses a character the database cannot hold, instead of breaking', async () => {
    const me = browser();
    await me.join('odd');
    const bad = me.api.editSettings({ body: { bio: 'a\0b' } });
    expect((await refusal(bad)).status).toBe(400);
    expect((await browser().raw('/v1/racks?q=%00')).status).toBe(400);
    expect((await browser().raw('/v1/racks/%E0%A4%A')).status).toBe(404);
  });

  it('finds what was looked for, with nothing in it read as a pattern', async () => {
    const { api } = browser();
    const found = async (q: string) => (await api.exploreRacks({ query: { q } })).data.items.length;
    expect(await found('ada')).toBeGreaterThan(0);
    for (const q of ['%', '_', '\\', `' or 1=1 --`]) expect(await found(q)).toBe(0);
  });
});

describe('figures', () => {
  it('move once a night and not when somebody changes their rack', async () => {
    const { api } = browser();
    const racks = async () => (await api.getApp({ params: { slug: 'jellyfin' } })).data.racks;
    const before = await racks();
    const me = browser();
    await me.join('counted');
    await me.add('jellyfin');
    expect(await racks()).toEqual(before);
    await countRacks(pool);
    if (before.status !== 'ok') throw new Error('The sample has plenty of them.');
    expect(await racks()).toMatchObject({ status: 'ok', value: before.value + 1 });
  });

  it('are withheld below the minimum, and leave out what only one or two do', async () => {
    const { api } = browser();
    await run(
      `delete from people where id in (select id from people where handle <> 'ada' order by id offset 30)`,
    );
    await countRacks(pool);
    const [least = ''] = await list(`select a.slug from apps a join counted_items i on i.app_id = a.id
      group by a.slug having count(*) < 20 order by count(*) desc, a.slug limit 1`);
    const { data: rare } = await api.getApp({ params: { slug: least } });
    expect(rare.racks).toEqual({ status: 'not-enough-data', minimum: 20 });
    expect(rare.oftenWith).toEqual({ status: 'not-enough-data', minimum: 20 });

    // Twenty people run this, all with one other app but for two with a third.
    await run('delete from people');
    for (let index = 0; index < 20; index += 1) {
      const person = browser();
      await person.join(`p${index}x`);
      const items = [{ appId: 'app_jellyfin' }, { appId: index < 2 ? 'app_kopia' : 'app_immich' }];
      await person.api.importItems({ body: { items }, ifMatch: await person.etag() });
    }
    await countRacks(pool);
    const { data } = await api.getApp({ params: { slug: 'jellyfin' } });
    if (data.oftenWith.status !== 'ok') throw new Error('Twenty is enough.');
    expect(data.oftenWith).toMatchObject({ basis: 20, items: [{ app: { slug: 'immich' }, racks: 18 }] });
    expect(data.oftenWith.items).toHaveLength(1);
  });

  it('never name an app somebody typed in', async () => {
    const me = browser();
    await me.join('typist');
    await me.api.addItem({
      body: { custom: { name: 'Secret box', category: 'other' } },
      ifMatch: await me.etag(),
    });
    await countRacks(pool);
    expect(await list(`select app_id from counted_items where app_id like 'own_%'`)).toEqual([]);
  });

  it('count public racks alone', async () => {
    await run(`update people set visibility = 'private' where handle = 'ada'`);
    await run(`update people set hidden_at = now() where handle = 'bo'`);
    await countRacks(pool);
    const counted = await list(`select p.handle from counted_racks r join people p on p.id = r.person_id`);
    expect(counted).not.toContain('ada');
    expect(counted).not.toContain('bo');
  });
});

describe('the week', () => {
  it.each([
    ['2026-01-05T00:00:00Z', '2025-12-29', '2026-01-05'],
    ['2026-01-11T23:59:00Z', '2025-12-29', '2026-01-05'],
    ['2026-01-07T12:00:00Z', '2025-12-29', '2026-01-05'],
  ])('at %s is the last whole one', (now, from, until) => {
    const week = lastWeek(new Date(now));
    expect([week.from, week.until].map((one) => one.toISOString().slice(0, 10))).toEqual([from, until]);
  });
});

describe('Monday’s e-mail', () => {
  const zone = process.env.TZ;
  afterEach(() => (process.env.TZ = zone));

  it.each([
    ['UTC', '2030-01-07T05:59:00Z', false],
    ['UTC', '2030-01-07T06:00:00Z', true],
    ['UTC', '2030-01-08T06:01:00Z', false],
    ['America/Los_Angeles', '2030-01-07T13:59:00Z', false],
    ['America/Los_Angeles', '2030-01-07T14:00:00Z', true],
    // Six on Monday in Tokyo is still Sunday in the week that is being told about.
    ['Asia/Tokyo', '2030-01-06T21:00:00Z', false],
    ['Asia/Tokyo', '2030-01-07T00:00:00Z', true],
    ['UTC', '2030-01-09T09:00:00Z', false],
  ])('in %s at %s: %s', (tz, now, due) => {
    process.env.TZ = tz;
    expect(roundupIsDue(new Date(now))).toBe(due);
  });
});

describe('regular jobs', () => {
  // A Monday, at nine in the morning.
  const monday = new Date('2030-01-07T09:00:00Z');
  const jobs = (now: Date) => runJobs({ ...services, site: ORIGIN }, now);

  it('send the roundup once, only to those who asked, and name nobody who is hidden', async () => {
    const [reader, quiet, friend, shy] = [browser(), browser(), browser(), browser()];
    vi.useFakeTimers({ now: new Date('2030-01-03T10:00:00Z'), toFake: ['Date'] });
    await reader.join('reader');
    await quiet.join('quiet');
    await friend.join('friend');
    await shy.join('shy');
    for (const one of [friend, shy]) await one.add('jellyfin');
    for (const one of [reader, quiet]) {
      await one.api.followPerson({ params: { handle: 'friend' } });
      await one.api.followPerson({ params: { handle: 'shy' } });
    }
    await reader.api.editSettings({ body: { notifications: { weeklyRoundupEmail: true } } });
    await shy.api.editRack({ body: { visibility: 'private' }, ifMatch: await shy.etag() });
    outbox.messages.length = 0;

    await jobs(new Date('2030-01-07T05:00:00Z'));
    expect(outbox.messages).toEqual([]);
    await jobs(monday);
    await jobs(new Date(monday.getTime() + 60_000));
    expect(outbox.messages.map((one) => one.to)).toEqual(['reader@new.test']);
    const { text = '' } = outbox.messages[0] ?? {};
    expect(text).toContain('Person friend (@friend): added Jellyfin');
    expect(text).toContain(`${ORIGIN}/settings`);
    expect(text).not.toContain('shy');
  });

  it('carry on with the others after a stop, and when one e-mail cannot be made or sent', async () => {
    for (const handle of ['first', 'second', 'third']) {
      const me = browser();
      await me.join(handle);
      await me.api.followPerson({ params: { handle: 'ada' } });
      await me.api.editSettings({ body: { notifications: { weeklyRoundupEmail: true } } });
    }
    await run(
      `update rack_items set added_at = '2030-01-02' where person_id = (select id from people where handle = 'ada')`,
    );
    outbox.messages.length = 0;
    const send = vi
      .spyOn(services.mailer, 'send')
      .mockImplementationOnce(() => Promise.reject(new Error('The mail server is away.')));
    await jobs(monday);
    expect(send).toHaveBeenCalledTimes(3);
    expect(outbox.messages).toHaveLength(2);
    // As if it had stopped before the last one.
    await run(`update people set roundup_week = null where email = $1`, [outbox.messages[1]?.to]);
    await jobs(new Date(monday.getTime() + 60_000));
    expect(outbox.messages).toHaveLength(3);
    expect(outbox.messages[2]?.to).toBe(outbox.messages[1]?.to);
    send.mockRestore();
  });

  it('try everyone again when the mail server itself is away', async () => {
    const me = browser();
    await me.join('waiting');
    await me.api.followPerson({ params: { handle: 'ada' } });
    await me.api.editSettings({ body: { notifications: { weeklyRoundupEmail: true } } });
    await run(
      `update rack_items set added_at = '2030-01-02' where person_id = (select id from people where handle = 'ada')`,
    );
    outbox.messages.length = 0;
    // Nothing listens there, so this is the real mailer finding nobody.
    const mailer = createMailer({ url: 'smtp://127.0.0.1:1', from: 'site@new.test' });
    await runJobs({ ...services, mailer, site: ORIGIN }, monday);
    await jobs(new Date(monday.getTime() + 60_000));
    expect(outbox.messages.map((one) => one.to)).toEqual(['waiting@new.test']);
  });

  it('remove what has run out and keep the rest', async () => {
    const me = browser();
    await me.join('stayer');
    await me.api.addWant({ body: { appId: 'app_jellyfin' } });
    await browser().api.passkeySignInOptions();
    await browser().api.sendEmailLink({ body: { email: 'stayer@new.test' } });
    const custom = { name: 'Shed Monitor', category: 'other' as const };
    const added = await me.api.addItem({ body: { custom }, ifMatch: await me.etag() });
    const removed = await me.api.removeItem({
      params: { id: added.data.items[0]?.id ?? '' },
      ifMatch: added.etag ?? '',
    });
    await run(
      `update reports set detail = 'Old words.', status = 'dismissed', decided_at = now() - interval '91 days'`,
    );
    const count = async (table: string) => (await list(`select 1 from ${table}`)).length;

    await clean(pool, new Date());
    expect(await count('sessions')).toBe(1);
    expect(await count('email_links')).toBe(1);
    expect(await count(`apps where created_by is not null`)).toBe(1);
    expect(await count(`reports where detail <> ''`)).toBe(0);

    await me.api.deleteStopped({
      params: { id: removed.data.stopped[0]?.id ?? '' },
      ifMatch: removed.etag ?? '',
    });
    await clean(pool, new Date(Date.now() + 31 * DAY));
    for (const table of ['sessions', 'email_links', 'passkey_challenges', 'replies']) {
      expect(await count(table), table).toBe(0);
    }
    expect(await count(`apps where created_by is not null`)).toBe(0);
    expect(await count(`people where handle = 'stayer'`)).toBe(1);
  });

  it('are tried again after a fault', async () => {
    const broken = { ...services, site: ORIGIN };
    const spy = vi.spyOn(services.limiter, 'sweep').mockImplementationOnce(() => {
      throw new Error('Something broke.');
    });
    await expect(runJobs(broken, monday)).rejects.toThrow('Something broke.');
    await runJobs(broken, monday);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(await list(`select done_for from jobs where name = 'count'`)).toEqual(['2030-01-07']);
  });
});

describe('push messages', () => {
  const keys = { p256dh: 'key', auth: 'auth' };

  it('go to browser makers and nowhere else', async () => {
    const me = browser();
    await me.join('pushed');
    const subscribe = (endpoint: string) => me.api.subscribePush({ body: { endpoint, keys } });
    for (const endpoint of [
      'https://192.168.1.1/admin',
      'https://nas.local/',
      'https://fcm.googleapis.com.evil.test/x',
      'https://evil.test/fcm.googleapis.com',
      'https://fcm.googleapis.com:8443/x',
      'https://notify.windows.com.evil.test/',
    ]) {
      expect((await refusal(subscribe(endpoint))).status, endpoint).toBe(422);
    }
    const { id } = (await subscribe('https://fcm.googleapis.com/fcm/send/abc')).data;
    expect((await subscribe('https://fcm.googleapis.com/fcm/send/abc')).data.id).toBe(id);
    await subscribe('https://web.push.apple.com/abc');

    const next = browser();
    await next.join('nextuser');
    const taken = await next.api.subscribePush({
      body: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys },
    });
    // The browser is theirs now, and its old owner can no longer end it.
    expect(taken.data.id).not.toBe(id);
    expect((await refusal(me.api.unsubscribePush({ params: { id } }))).status).toBe(404);
  });

  it('are sent for what a person wants to hear, after it has happened', async () => {
    const [me, fan] = [browser(), browser()];
    await me.join('popular');
    await fan.join('fan');
    await fan.api.followPerson({ params: { handle: 'popular' } });
    expect(pushed.map((one) => one.kind)).toEqual(['followed']);
    await me.api.editSettings({ body: { notifications: { followed: false } } });
    const another = browser();
    await another.join('another');
    await another.api.followPerson({ params: { handle: 'popular' } });
    expect(pushed).toHaveLength(1);
  });
});

describe('a buzz', () => {
  it('comes once, and never from somebody they could not look up', async () => {
    const [me, ghost, fan] = [browser(), browser(), browser()];
    await me.join('popular');
    await ghost.join('ghost');
    await fan.join('fan');
    await ghost.api.editRack({ body: { visibility: 'private' }, ifMatch: await ghost.etag() });
    for (const one of [ghost, fan]) {
      for (let times = 0; times < 3; times += 1) {
        await one.api.followPerson({ params: { handle: 'popular' } });
        await one.api.unfollowPerson({ params: { handle: 'popular' } });
      }
    }
    expect(pushed).toHaveLength(1);
  });
});

describe('the owner’s commands', () => {
  const config = { port: 0, origins: [ORIGIN], databaseUrl: '', mail: null };
  const command = (...args: string[]) => admin(direct(pool), config, args);
  const tokenIn = (text: string) => /token=([\w-]+)/.exec(text)?.[1] ?? '';

  it('make a link for someone who is joining, and for someone who has', async () => {
    const me = browser();
    const signUp = { handle: 'homely', displayName: 'Homely' };
    await me.api.sendEmailLink({ body: { email: 'Home@new.test', signUp } });
    const made = await command('link', 'home@NEW.test');
    expect(made).toContain('@homely');
    const joined = await me.api.openEmailLink({ body: { token: tokenIn(made) } });
    expect(joined.data).toMatchObject({ isNew: true, session: { person: { handle: 'homely' } } });
    const back = await browser().api.openEmailLink({
      body: { token: tokenIn(await command('link', 'home@new.test')) },
    });
    expect(back.data.isNew).toBe(false);
    // Asking on the sign-in page leaves nothing behind, so the answer names the page that does.
    await browser().api.sendEmailLink({ body: { email: 'stranger@new.test' } });
    expect(await command('link', 'stranger@new.test')).toMatch(/Nobody with that address[^]*\/sign-up/);
  });

  it('put somebody else out of an account', async () => {
    const me = browser();
    await me.join('robbed');
    expect(await command('sign-out', '@robbed')).toMatch(/signed out everywhere/);
    expect((await me.api.getSession()).data.role).toBe('visitor');
    expect(await command('sign-out', 'nobody')).toBe('Nobody has that handle.');
  });

  it('leaves nothing running that somebody had just asked for', async () => {
    const me = browser();
    await me.join('robbed');
    const [id = ''] = await list(`select id from people where handle = 'robbed'`);
    let change: Promise<unknown> = Promise.resolve();
    await transaction(pool, { readOnly: false }, async (db) => {
      await admin(db, { origins: [ORIGIN], mail: null, port: 0, databaseUrl: '' }, ['sign-out', 'robbed']);
      change = refusal(me.api.editSettings({ body: { displayName: 'Still here' } }));
      // It has to be waiting for its turn, or this would show nothing.
      await vi.waitFor(async () =>
        expect(await list('select pid from pg_locks where not granted')).not.toEqual([]),
      );
    });
    expect(await change).toMatchObject({ status: 401 });
    expect(await list('select display_name from people where id = $1', [id])).not.toContain('Still here');
  });

  it('choose moderators and show a hidden rack again', async () => {
    const me = browser();
    await me.join('helper');
    expect((await refusal(me.api.listReports())).status).toBe(403);
    await command('moderator', '@helper');
    expect((await me.api.listReports()).data.items.length).toBeGreaterThan(0);
    await command('member', 'helper');
    expect((await refusal(me.api.listReports())).status).toBe(403);

    await service.hideRack('bo');
    const look = () => browser().api.getRack({ params: { handle: 'bo' } });
    expect((await refusal(look())).status).toBe(404);
    await command('unhide', 'bo');
    expect((await look()).data.owner.handle).toBe('bo');
    expect(await command('unhide', 'nobody')).toBe('Nobody has that handle.');
    expect(await command()).toContain('link <e-mail address>');
  });
});

describe('limits', () => {
  it('count visitors apart', async () => {
    await reset();
    const check = (address: string) =>
      browser({ 'X-Forwarded-For': address }).api.checkHandle({ params: { handle: 'someone' } });
    for (let index = 0; index < 60; index += 1) await check('10.0.0.1');
    expect((await refusal(check('10.0.0.1'))).status).toBe(429);
    await expect(check('10.0.0.2')).resolves.toBeDefined();
  });

  it('count a whole IPv6 network as one visitor', () => {
    expect(networkOf('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::');
    expect(networkOf('2001:DB8:1:2:3:4:5:6')).toBe('2001:db8:1:2::');
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::');
    expect(networkOf('::1')).toBe('0:0:0:0::');
    expect(networkOf('::ffff:192.168.1.5')).toBe('192.168.1.5');
    expect(networkOf('192.168.1.5')).toBe('192.168.1.5');
  });

  it('stop one place making accounts without end', async () => {
    const join = (n: number) => browser({ 'X-Forwarded-For': '203.0.113.9' }).join(`crowd-${n}`);
    await reset(['linksFromVisitor']);
    for (let n = 0; n < 20; n += 1) await join(n);
    expect((await refusal(join(20))).status).toBe(429);
    await browser({ 'X-Forwarded-For': '203.0.113.10' }).join('elsewhere');
  });

  it('stop one person changing things without end', async () => {
    const me = browser();
    await me.join('busy');
    const follow = () => me.api.followApp({ params: { slug: 'jellyfin' } });
    for (let index = 0; index < 120; index += 1) await follow();
    expect((await refusal(follow())).status).toBe(429);
  });
});

describe('limits and an intruder', () => {
  const at = (address: string) => browser({ 'X-Forwarded-For': address });

  it('never keep an owner from putting somebody out', async () => {
    const [owner, intruder] = [at('203.0.113.1'), at('203.0.113.2')];
    await owner.join('owner');
    await intruder.signIn('owner@new.test');
    const follow = () => intruder.api.followApp({ params: { slug: 'jellyfin' } });
    for (let index = 0; index < 120; index += 1) await follow();
    expect((await refusal(follow())).status).toBe(429);
    for (let index = 0; index < 600; index += 1) {
      services.limiter.attempt('memberReads', `${await ownerId()} 203.0.113.2`);
    }
    expect((await refusal(intruder.api.getSettings())).status).toBe(429);

    expect((await owner.api.getSettings()).data.passkeys).toBe(0);
    await owner.api.signOutElsewhere();
    expect((await intruder.api.getSession()).data.role).toBe('visitor');
  });
  const ownerId = async () => (await list(`select id from people where handle = 'owner'`))[0];
});

describe('the log', () => {
  it('has the operation and never the handle, address, note or link', async () => {
    const lines: string[] = [];
    const keep = (...parts: unknown[]) => void lines.push(parts.join(' '));
    const spies = (['log', 'warn', 'error'] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation(keep),
    );
    const me = browser();
    await me.join('private-person');
    await me.add('jellyfin', { note: 'Kept in the attic.' });
    await me.api.getRack({ params: { handle: 'private-person' }, query: { key: 'sesame' } });
    await me.api.exploreRacks({ query: { q: 'curious' } });
    await refusal(me.api.getRack({ params: { handle: 'nobody-here' } }));
    for (const spy of spies) spy.mockRestore();
    const log = lines.join('\n');
    expect(log).toMatch(/^GET getRack 200 \d+ms$/m);
    expect(log).toMatch(/^GET getRack 404 \d+ms [A-Z0-9]{8}$/m);
    expect(log).not.toMatch(/private-person|new\.test|attic|sesame|curious|nobody-here|token/);
  });
});
