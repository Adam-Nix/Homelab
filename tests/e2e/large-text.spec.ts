import { expect, expectNoSidewaysScroll, signIn, test } from '../support/fixtures';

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
    await page.evaluate(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('html { font-size: 200% !important }');
      document.adoptedStyleSheets = [sheet];
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
}

test('app names on the first run are not squeezed to a letter a line', async ({ page, context }) => {
  await signIn(context, 'ada');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/welcome');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('html { font-size: 200% !important }');
    document.adoptedStyleSheets = [sheet];
  });
  const name = page.getByRole('button', { name: /Paperless/ }).locator('span');
  // Wide enough for the longest word of a common app's name.
  await expect.poll(async () => (await name.boundingBox())?.width).toBeGreaterThan(150);
});
