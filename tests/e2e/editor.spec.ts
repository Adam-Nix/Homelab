import type { BrowserContext, Page } from '@playwright/test';
import { baseURL } from '../support/base-url';
import { expect, test } from '../support/fixtures';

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
}

async function open(page: Page) {
  await page.goto('/my-rack');
  await page.waitForLoadState('networkidle');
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

    test('the drawer’s Close button is reached and used without moving the page', async ({
      page,
      context,
    }) => {
      await signUp(context, 40);
      await open(page);
      const unit = units(page).nth(30);
      await unit.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      const at = () => page.evaluate(() => window.scrollY);
      const before = await at();
      await unit.press('Enter');
      const close = page.getByRole('button', { name: 'Close', exact: true });
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      expect(await at()).toBe(before);
      await page.keyboard.press('Enter');
      await expect(unit).toBeFocused();
      expect(await at()).toBe(before);
    });
  });
}
