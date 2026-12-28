import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScroll, signIn, test } from '../support/fixtures';
import { hydrated } from '../support/hydrated';

const doubleText = (page: Page) =>
  page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('html { font-size: 200% !important }');
    document.adoptedStyleSheets = [sheet];
  });

/** 200% text on a narrow phone, on the screens with forms and buttons. */
const screens = [
  { path: '/sign-in' },
  { path: '/sign-up' },
  { path: '/offline' },
  { path: '/settings', as: 'ada' as const },
  { path: '/welcome', as: 'ada' as const },
];

for (const { path, as } of screens) {
  test(`${path} does not scroll sideways with text twice the size`, async ({ page, context }) => {
    if (as) await signIn(context, as);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await doubleText(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
}

test('app names on the first run are not squeezed to a letter a line', async ({ page, context }) => {
  await signIn(context, 'ada');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/welcome');
  await page.waitForLoadState('networkidle');
  await doubleText(page);
  const name = page.getByRole('button', { name: /Paperless/ }).locator('span');
  // Wide enough for the longest word of a common app's name.
  await expect.poll(async () => (await name.boundingBox())?.width).toBeGreaterThan(150);
});

test('the list of mistakes on sign-up does not push the page sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/sign-up');
  await page.waitForLoadState('networkidle');
  await doubleText(page);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  // The email address in the example is the longest word there is.
  await expect(page.getByRole('alert')).toContainText('name@example.com');
  await expectNoSidewaysScroll(page);
});

test('a message with Undo keeps its words wide and lets the buttons wrap below', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await hydrated(page, '[data-unit]');
  await page.locator('[data-unit]').first().click();
  await page.getByRole('button', { name: 'Take out of homelab' }).click();
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeVisible();
  await doubleText(page);
  const words = page.getByRole('status').getByText(/taken out/);
  await expect.poll(async () => (await words.boundingBox())?.width).toBeGreaterThan(200);
  await expect(undo).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Close message' })).toBeInViewport({ ratio: 1 });
});
