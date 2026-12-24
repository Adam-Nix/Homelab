import type { BrowserContext, Page } from '@playwright/test';
import { baseURL } from '../support/base-url';
import { allow, allowStatus, expect, forceFailure, test } from '../support/fixtures';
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

async function open(page: Page, path = '/my-rack') {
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
  test.describe(`a long rack at ${viewport.width} by ${viewport.height}`, () => {
    test.use({ viewport });

    for (const whose of ['your rack', 'a public rack']) {
      test(`the drawer’s Close button is reached and used without moving the page, on ${whose}`, async ({
        page,
        context,
      }) => {
        const handle = await signUp(context, 40);
        await open(page, whose === 'your rack' ? '/my-rack' : `/@${handle}`);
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
  await page.goto('/my-rack/import', { waitUntil: 'commit' });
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
        allowStatus(context, 412);
        allow(context, /net::ERR_INTERNET_DISCONNECTED/);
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

        const question = page.getByRole('dialog', { name: 'Two versions of your rack' });
        await expect(question).toBeVisible();
        await page.reload();
        await expect(question).toBeVisible();
        await expect(page.getByText('1 change waiting to be sent')).toBeAttached();
        await question.getByRole('button', { name: choice }).click();

        await expect(question).toBeHidden();
        await expect.poll(() => savedNote(context)).toBe(kept);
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
  const question = page.getByRole('dialog', { name: 'Two versions of your rack' });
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
