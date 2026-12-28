import type { BrowserContext, Page } from '@playwright/test';
import { baseURL } from '../support/base-url';
import { allow, allowStatus, expect, expectNoAxeViolations, forceFailure, test } from '../support/fixtures';
import { hydrated } from '../support/hydrated';

const headers = { origin: baseURL };

/** A new account with this many catalogue apps in its rack, so no other test shares it. */
async function signUp(context: BrowserContext, apps: number) {
  const handle = `editor-${crypto.randomUUID().slice(0, 8)}`;
  const email = `${handle}@example.test`;
  await context.request.post('/v1/auth/email-links', {
    data: { email, signUp: { handle, displayName: 'Editor' } },
    headers,
  });
  const outbox = await context.request.get(`/v1/mock/outbox?email=${email}`);
  const { link } = (await outbox.json()) as { link: string };
  const token = new URL(link, baseURL).searchParams.get('token');
  await context.request.post('/v1/auth/email-links/use', { data: { token }, headers });

  const session = await context.request.get('/v1/session');
  const { csrfToken } = (await session.json()) as { csrfToken: string };
  const catalogue = await context.request.get(`/v1/apps?limit=${apps}`);
  const { items } = (await catalogue.json()) as { items: { id: string }[] };
  const rack = await context.request.get('/v1/me/rack');
  const imported = await context.request.post('/v1/me/rack/imports', {
    data: { items: items.map(({ id }) => ({ appId: id })) },
    headers: {
      ...headers,
      'X-CSRF-Token': csrfToken,
      'If-Match': rack.headers().etag ?? '',
      'Idempotency-Key': crypto.randomUUID(),
    },
  });
  expect(imported.ok()).toBe(true);
  return handle;
}

async function open(page: Page, path = '/my-homelab') {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await hydrated(page);
}

const units = (page: Page) => page.locator('[data-unit]');

test.describe('typing a note', () => {
  for (const delay of [150, 0]) {
    test(`keys land where the caret is, ${delay} ms apart`, async ({ page, context }) => {
      await signUp(context, 1);
      await open(page);
      await units(page).first().click();
      const note = page.getByRole('textbox', { name: 'Why I run it' });
      await note.pressSequentially('helloworld');
      for (const key of Array<string>('world'.length).fill('ArrowLeft')) await note.press(key);
      await note.pressSequentially('big ', { delay });
      await expect(note).toHaveValue('hellobig world');

      // Closing the drawer still keeps what was typed.
      await page.getByRole('button', { name: 'Close', exact: true }).click();
      await units(page).first().click();
      await expect(note).toHaveValue('hellobig world');
    });
  }
});

for (const viewport of [
  { width: 1366, height: 768 },
  { width: 1024, height: 600 },
]) {
  test.describe(`a long homelab at ${viewport.width} by ${viewport.height}`, () => {
    test.use({ viewport });

    for (const whose of ['your homelab', 'a public homelab']) {
      test(`the drawer’s Close button is reached and used without moving the page, on ${whose}`, async ({
        page,
        context,
      }) => {
        const handle = await signUp(context, 40);
        await open(page, whose === 'your homelab' ? '/my-homelab' : `/@${handle}`);
        const unit = units(page).nth(30);
        await unit.evaluate((element) => element.scrollIntoView({ block: 'center' }));
        const at = () => page.evaluate(() => window.scrollY);
        const before = await at();
        await unit.press('Enter');
        const close = page.getByRole('button', { name: 'Close', exact: true });
        await expect(page.locator('h2:focus')).toBeVisible();
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        expect(await at()).toBe(before);
        await page.keyboard.press('Enter');
        await expect(unit).toBeFocused();
        expect(await at()).toBe(before);
      });
    }
  });
}

test('the Compose box is the same box, with focus, once the script arrives', async ({ page, context }) => {
  await signUp(context, 1);
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/my-homelab/import', { waitUntil: 'commit' });
  const box = page.getByRole('textbox', { name: 'Your Compose file' });
  await expect(box).toHaveAttribute('readonly', '');
  await box.focus();
  const first = await box.elementHandle();
  release();
  await expect(box).not.toHaveAttribute('readonly');
  await page.waitForLoadState('networkidle');
  expect(await first.evaluate((element) => element === document.activeElement)).toBe(true);
});

/** Changes the first note straight at the service, as another device would. */
async function noteFromElsewhere(context: BrowserContext, note: string) {
  const session = await context.request.get('/v1/session');
  const { csrfToken } = (await session.json()) as { csrfToken: string };
  const rack = await context.request.get('/v1/me/rack');
  const { items } = (await rack.json()) as { items: { id: string }[] };
  const changed = await context.request.patch(`/v1/me/rack/items/${items[0]?.id}`, {
    data: { note },
    headers: { ...headers, 'X-CSRF-Token': csrfToken, 'If-Match': rack.headers().etag ?? '' },
  });
  expect(changed.ok()).toBe(true);
}

async function savedNote(context: BrowserContext) {
  const rack = await context.request.get('/v1/me/rack');
  return ((await rack.json()) as { items: { note: string }[] }).items[0]?.note;
}

for (const [device, viewport] of [
  ['a phone', { width: 390, height: 844 }],
  ['a desktop', { width: 1366, height: 768 }],
] as const) {
  test.describe(`two versions of a note, on ${device}`, () => {
    test.use({ viewport });

    for (const [choice, kept] of [
      ['Keep this device’s', 'written here'],
      ['Keep my account’s', 'written elsewhere'],
    ] as const) {
      test(`${choice}, after a reload while the question is open`, async ({ page, context }) => {
        expectClashes(context);
        await signUp(context, 1);
        await open(page);
        await units(page).first().click();
        const note = page.getByRole('textbox', { name: 'Why I run it' });
        await context.setOffline(true);
        await note.fill('written here');
        await page.getByRole('button', { name: 'Save note' }).click();
        await expect(page.getByText('It will be sent', { exact: false })).toBeVisible();
        await page.getByRole('button', { name: 'Close', exact: true }).click();
        await noteFromElsewhere(context, 'written elsewhere');
        await context.setOffline(false);

        const question = page.getByRole('dialog', { name: 'Two versions of your homelab' });
        await expect(question).toBeVisible();
        await page.reload();
        await expect(question).toBeVisible();
        await expect(page.getByText('1 change waiting to be sent')).toBeAttached();
        await question.getByRole('button', { name: choice }).click();

        await expect(question).toBeHidden();
        await expect.poll(() => savedNote(context), { timeout: 15_000 }).toBe(kept);
        await expect(page.getByText(/waiting to be sent/)).toHaveCount(0);
        await page.reload();
        await hydrated(page);
        await expect(units(page)).toHaveCount(1);
        await expect(question).toBeHidden();
      });
    }
  });
}

/** The text size a reader sets for themselves, by a stylesheet the content policy allows. */
const textSize = (page: Page, percent: number) =>
  page.evaluate((size) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`html { font-size: ${size}% !important }`);
    document.adoptedStyleSheets = [sheet];
  }, percent);

test('the two-versions buttons stay in view only where there is height to spare', async ({
  page,
  context,
}) => {
  allowStatus(context, 412);
  allow(context, /net::ERR_INTERNET_DISCONNECTED/);
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(context, 1);
  await open(page);
  await units(page).first().click();
  await context.setOffline(true);
  await page.getByRole('textbox', { name: 'Why I run it' }).fill('written here');
  await page.getByRole('button', { name: 'Save note' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await noteFromElsewhere(context, 'written elsewhere');
  await context.setOffline(false);
  const question = page.getByRole('dialog', { name: 'Two versions of your homelab' });
  await expect(question.getByRole('region', { name: 'What differs' })).toBeVisible();
  const keep = question.getByRole('button', { name: 'Keep this device’s' });

  for (const [width, height, percent, pinned] of [
    [390, 844, 100, true],
    [390, 844, 200, true],
    [320, 256, 100, false],
    [320, 568, 200, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await textSize(page, percent);
    await question.evaluate((node) => node.scrollTo(0, 0));
    const size = `${width}×${height} at ${percent}%`;
    if (pinned) await expect(keep, size).toBeInViewport({ ratio: 1 });
    else await expect(keep, size).not.toBeInViewport();
  }
});

test('a change the service keeps failing on can be discarded', async ({ page, context }) => {
  await signUp(context, 1);
  await open(page);
  await forceFailure(context, 'editItem', 500);
  await units(page).first().click();
  await page.getByRole('textbox', { name: 'Why I run it' }).fill('never taken');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('It will be sent later.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  // It is tried again on its own, a little later each time.
  const discard = page.getByRole('button', { name: 'Discard this change' });
  await expect(discard).toBeVisible({ timeout: 20_000 });
  await discard.click();
  await expect(discard).toBeHidden();
  await expect(page.getByText(/waiting to be sent|were sent/)).toHaveCount(0);
});

/** A change made straight at the service, as another device would make it. */
async function elsewhere(context: BrowserContext, method: string, path: string, data?: object) {
  const session = await context.request.get('/v1/session');
  const { csrfToken } = (await session.json()) as { csrfToken: string };
  const rack = await context.request.get('/v1/me/rack');
  const reply = await context.request.fetch(`/v1/me/rack${path}`, {
    method,
    data,
    headers: {
      ...headers,
      'X-CSRF-Token': csrfToken,
      'If-Match': rack.headers().etag ?? '',
      'Idempotency-Key': crypto.randomUUID(),
    },
  });
  expect(reply.ok()).toBe(true);
}

interface Saved {
  visibility: string;
  items: { id: string; note: string; app: { name: string } }[];
  stopped: { id: string; note: string; app: { name: string } }[];
}

const atService = async (context: BrowserContext) =>
  (await (await context.request.get('/v1/me/rack')).json()) as Saved;

/** Errors the browser reports for the requests these tests cut off or make clash. */
function expectClashes(context: BrowserContext) {
  allowStatus(context, 412);
  allow(context, /net::ERR_INTERNET_DISCONNECTED|WebKit encountered an internal error/);
}

const question = (page: Page) => page.getByRole('dialog', { name: 'Two versions of your homelab' });
const keepThese = (page: Page) => question(page).getByRole('button', { name: 'Keep this device’s' }).click();

test('keeping this device’s has back what was forgotten elsewhere, and the reason written here', async ({
  page,
  context,
}) => {
  expectClashes(context);
  await signUp(context, 2);
  const [first, second] = (await atService(context)).items;
  await elsewhere(context, 'DELETE', `/items/${first?.id}`);
  await elsewhere(context, 'DELETE', `/items/${second?.id}`);
  const stopped = (await atService(context)).stopped;
  const named = (name = '') => stopped.find((one) => one.app.name === name)?.id;
  const [back, kept] = [first?.app.name ?? '', second?.app.name ?? ''];

  await open(page);
  await context.setOffline(true);
  await page.getByRole('button', { name: `Put it back: ${back}` }).click();
  await page.getByRole('button', { name: `Edit reason for ${kept}` }).click();
  await page.getByRole('textbox', { name: 'Anything to add (optional)' }).fill('written here');
  await page.getByRole('button', { name: 'Save reason' }).click();
  await expect(page.getByText('It will be sent later.', { exact: false }).first()).toBeAttached();
  await elsewhere(context, 'DELETE', `/stopped/${named(back)}`);
  await elsewhere(context, 'POST', `/stopped/${named(kept)}/restore`);
  await context.setOffline(false);

  await keepThese(page);
  await expect
    .poll(
      async () => {
        const now = await atService(context);
        return [now.items.map((one) => one.app.name), now.stopped.map((one) => [one.app.name, one.note])];
      },
      { timeout: 15_000 },
    )
    .toEqual([[back], [[kept, 'written here']]]);
});

test('a rack kept private here ends private, though the other device made it link-only', async ({
  page,
  context,
}) => {
  expectClashes(context);
  await signUp(context, 1);
  await elsewhere(context, 'PATCH', '', { visibility: 'private' });
  await open(page);
  await context.setOffline(true);
  await page.getByRole('radio', { name: /^Public/ }).check();
  await page.getByRole('radio', { name: /^Private/ }).check();
  await elsewhere(context, 'PATCH', '', { visibility: 'link' });
  await context.setOffline(false);

  await keepThese(page);
  await expect.poll(async () => (await atService(context)).visibility, { timeout: 15_000 }).toBe('private');
});

test('after the session ends, the question shows and keeps the words as they are', async ({
  page,
  context,
}) => {
  expectClashes(context);
  allowStatus(context, 401);
  const handle = await signUp(context, 2);
  const [, second] = (await atService(context)).items;
  await elsewhere(context, 'PATCH', `/items/${second?.id}`, { note: 'never touched here' });
  await open(page);
  await units(page).first().click();
  await context.setOffline(true);
  await page.getByRole('textbox', { name: 'Why I run it' }).fill('written here');
  await page.getByRole('button', { name: 'Save note' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await context.clearCookies();
  await context.setOffline(false);
  await page.reload();
  // It asks who is here more than once. An answer from after signing in again would send the change.
  await page.waitForLoadState('networkidle');
  // The words not needed for sending are taken off the device first.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((resolve) => {
            const request = indexedDB.open('homelab-offline');
            request.onsuccess = () => resolve(request.result);
          });
          const records = await new Promise<unknown[]>((resolve) => {
            const request = db.transaction('accounts').objectStore('accounts').getAll();
            request.onsuccess = () => resolve(request.result as unknown[]);
          });
          db.close();
          return JSON.stringify(records);
        }),
      { timeout: 15_000 },
    )
    .not.toContain('never touched here');

  const email = `${handle}@example.test`;
  await context.request.post('/v1/auth/email-links', { data: { email }, headers });
  const outbox = await context.request.get(`/v1/mock/outbox?email=${email}`);
  const { link } = (await outbox.json()) as { link: string };
  const token = new URL(link, baseURL).searchParams.get('token');
  await context.request.post('/v1/auth/email-links/use', { data: { token }, headers });
  const [first] = (await atService(context)).items;
  await elsewhere(context, 'PATCH', `/items/${first?.id}`, { note: 'written elsewhere' });
  await open(page);

  const here = question(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'This device', exact: true }) });
  await expect(here.getByText('never touched here')).toBeVisible();
  await keepThese(page);
  await expect
    .poll(async () => (await atService(context)).items.map((one) => one.note), { timeout: 15_000 })
    .toEqual(['written here', 'never touched here']);
});

test('a change of who can see the rack is not called saved while it waits', async ({ page, context }) => {
  expectClashes(context);
  await signUp(context, 1);
  await open(page);
  await context.setOffline(true);
  await page.getByRole('radio', { name: /^Private/ }).check();
  const waiting = page.getByText('Until then others still see the old setting.', { exact: false });
  await expect(waiting).toBeVisible();
  await expect(page.getByText('Saved', { exact: true })).toHaveCount(0);
  await context.setOffline(false);
  await expect.poll(async () => (await atService(context)).visibility, { timeout: 15_000 }).toBe('private');
  await expect(waiting).toBeHidden();
});

test('keeping this device’s leaves a rack as private as another device made it', async ({
  page,
  context,
}) => {
  expectClashes(context);
  await signUp(context, 1);
  await elsewhere(context, 'PATCH', '', { visibility: 'public' });
  const [first] = (await atService(context)).items;
  await open(page);
  await units(page).first().click();
  await context.setOffline(true);
  await page.getByRole('textbox', { name: 'Why I run it' }).fill('written here');
  await page.getByRole('button', { name: 'Save note' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await elsewhere(context, 'PATCH', `/items/${first?.id}`, { note: 'written elsewhere' });
  await elsewhere(context, 'PATCH', '', { visibility: 'private' });
  await context.setOffline(false);

  await expect(question(page)).toBeVisible();
  await expect(question(page).getByText(/Who can see it:/)).toHaveCount(0);
  await keepThese(page);
  await expect
    .poll(
      async () => {
        const now = await atService(context);
        return [now.visibility, now.items[0]?.note];
      },
      { timeout: 15_000 },
    )
    .toEqual(['private', 'written here']);
});

test('a choice sends nothing once the account has changed under the question', async ({ page, context }) => {
  expectClashes(context);
  await signUp(context, 2);
  await elsewhere(context, 'PATCH', '', { visibility: 'public' });
  const [, second] = (await atService(context)).items;
  await elsewhere(context, 'DELETE', `/items/${second?.id}`);
  const stopped = (await atService(context)).stopped[0];
  await open(page);
  await context.setOffline(true);
  await page.getByRole('radio', { name: /^Only people with the link/ }).check();
  await page.getByRole('button', { name: `Forget ${second?.app.name}` }).click();
  await page.getByRole('button', { name: 'Forget it for good' }).click();
  await elsewhere(context, 'PATCH', `/stopped/${stopped?.id}`, { reason: null, note: 'edited elsewhere' });
  let asked = Date.now();
  page.on('request', () => (asked = Date.now()));
  await context.setOffline(false);
  await expect(question(page)).toBeVisible();
  // Edits made one after another are sent one after another, and each looks at the account again. One
  // that is late would show the newer version before the choice, which then counts.
  await expect.poll(() => Date.now() - asked, { timeout: 15_000 }).toBeGreaterThan(1500);

  const catalogue = await context.request.get('/v1/apps?q=jellyfin&limit=1');
  const [app] = ((await catalogue.json()) as { items: { id: string; name: string }[] }).items;
  await elsewhere(context, 'POST', '/items', { appId: app?.id, note: 'added meanwhile' });
  await elsewhere(context, 'PATCH', '', { visibility: 'private' });
  await keepThese(page);

  await expect(question(page).getByText('This changed while the question was open')).toBeVisible();
  await expect(question(page).getByText('added meanwhile').first()).toBeVisible();
  const now = await atService(context);
  expect([now.visibility, now.items.map((one) => one.note)]).toEqual(['private', ['added meanwhile', '']]);
});

test('settings keeps showing a waiting choice after a reload, and Save does not undo it', async ({
  page,
  context,
}) => {
  await signUp(context, 1);
  await elsewhere(context, 'PATCH', '', { visibility: 'public' });
  const mend = await forceFailure(context, 'editRack', 500);
  await open(page, '/settings');
  const privately = page.getByRole('radio', { name: /^Private/ });
  const save = page.getByRole('button', { name: 'Save who can see it' });
  await privately.check();
  await save.click();
  // It says so once it is written down here, and not before.
  await expect(page.getByText(/^Saved on this device\. .*others still see the old setting/)).toBeVisible();
  await open(page, '/settings');
  await expect(privately).toBeChecked();
  await mend();
  await save.click();
  await expect.poll(async () => (await atService(context)).visibility).toBe('private');
});

test('the app search opens its list when the answer comes after the typing', async ({ page, context }) => {
  await signUp(context, 1);
  let answer: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route(/\/v1\/apps\?/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/my-homelab/add');
  const box = page.getByRole('combobox', { name: 'Find an app' });
  await box.fill('Jellyfin');
  await page.waitForTimeout(400);
  answer();
  await expect(page.getByRole('option', { name: /^Jellyfin/ })).toBeVisible();
  await expect(box).toHaveValue('Jellyfin');

  // Nothing found closes it. Putting the typing mistake right opens it again.
  await box.fill('Jellyfinnn');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(page.getByText(/Jellyfinnn/)).toBeVisible();
  await box.fill('Jellyfin');
  await expect(page.getByRole('option', { name: /^Jellyfin/ })).toBeVisible();

  // Closed on purpose, it stays closed.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(page.getByRole('option')).toHaveCount(0);
});

test('what is typed in the app search as the page wakes up is kept', async ({ page, context }) => {
  await signUp(context, 1);
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/my-homelab/add', { waitUntil: 'commit' });
  const box = page.getByRole('combobox', { name: 'Find an app' }).or(page.getByLabel('Find an app')).first();
  await expect(box).toHaveAttribute('readonly', '');
  release();
  await box.fill('Jellyfin');
  await expect(page.getByRole('option', { name: /^Jellyfin/ })).toBeVisible();
});

test('adds a second machine, puts an app on it and shows visitors both', async ({
  page,
  context,
  browser,
}) => {
  const handle = await signUp(context, 3);
  await open(page);
  const add = async (opener: string, kind: string, name: string) => {
    await page.getByRole('button', { name: opener }).click();
    await page.getByRole('combobox', { name: 'Kind of machine' }).selectOption(kind);
    await page.getByRole('textbox', { name: /^Name/ }).fill(name);
    await page.getByRole('button', { name: 'Save machine' }).click();
  };
  await add('Add the machine it runs on', 'NAS', 'Big box');
  await add('Add another machine', 'Raspberry Pi', 'Attic Pi');

  // It goes straight on to what runs there.
  const ticks = page.getByRole('group', { name: 'Which apps run on Attic Pi?' });
  await expect(ticks.getByRole('checkbox').first()).toBeFocused();
  await ticks.getByRole('checkbox').first().check();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Save apps' }).click();
  await expect(page.getByRole('region', { name: 'Attic Pi 1 app' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Big box 2 apps' })).toBeVisible();
  await expectNoAxeViolations(page);

  // One more from its own drawer, and it is still so after a reload.
  await page
    .getByRole('region', { name: /^Big box/ })
    .locator('[data-unit]')
    .first()
    .click();
  await page.getByRole('combobox', { name: 'Runs on' }).selectOption('Attic Pi');
  await expect(page.getByRole('region', { name: 'Attic Pi 2 apps' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Attic Pi 2 apps' })).toBeVisible();

  const visitor = await browser.newContext({ baseURL });
  const theirs = await visitor.newPage();
  await theirs.goto(`/@${handle}`);
  await expect(theirs.getByRole('region', { name: 'Attic Pi 2 apps' })).toBeVisible();
  await expect(theirs.getByRole('region', { name: 'Big box 1 app' })).toBeVisible();
  await expectNoAxeViolations(theirs);
  await visitor.close();
});
