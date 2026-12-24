import type { BrowserContext, Page } from '@playwright/test';
import { baseURL } from '../support/base-url';
import { expect, test } from '../support/fixtures';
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
