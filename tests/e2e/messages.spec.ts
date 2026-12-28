import type { Page } from '@playwright/test';
import { allow, expect, signIn, test } from '../support/fixtures';

/** Names what has focus when the message lies over the whole of it. */
const hiddenByMessage = (page: Page) =>
  page.evaluate(() => {
    const focused = document.activeElement;
    const message = document.querySelector(
      '[data-print="hide"] button[title="Close message"]',
    )?.parentElement;
    if (!focused || !message || message.contains(focused)) return null;
    const box = focused.getBoundingClientRect();
    const over = message.getBoundingClientRect();
    const hidden =
      box.top >= over.top && box.bottom <= over.bottom && box.left >= over.left && box.right <= over.right;
    return hidden ? focused.textContent.trim().slice(0, 40) : null;
  });

for (const width of [320, 390]) {
  test(`a message never hides what has focus at ${width}×700`, async ({ page, context }) => {
    await signIn(context, 'rowan');
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/apps/jellyfin');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: /follow/i }).press('Enter');
    await expect(page.getByRole('button', { name: 'Close message' })).toBeVisible();
    // Past the undo and back, then on to the end of the page.
    for (let presses = 0; presses < 3; presses += 1) await page.keyboard.press('Tab');
    const hidden: string[] = [];
    const changelog = page.getByRole('link', { name: 'Changelog' });
    for (let presses = 0; presses < 80; presses += 1) {
      await page.keyboard.press('Tab');
      const found = await hiddenByMessage(page);
      if (found) hidden.push(found);
      if (await changelog.evaluate((node) => node === document.activeElement)) break;
    }
    await expect(changelog).toBeFocused();
    expect(hidden).toEqual([]);

    // Taking the room away again must not move the page under the person.
    const before = await page.evaluate(() => window.scrollY);
    await page.getByRole('button', { name: 'Close message' }).dispatchEvent('click');
    await expect(page.getByRole('button', { name: 'Close message' })).toBeHidden();
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThanOrEqual(1);
  });
}

test('offline, a list with no saved copy says so soon', async ({ page, context }) => {
  // What Chromium, Firefox and Safari say about a file they can't fetch.
  allow(
    context,
    /ERR_INTERNET_DISCONNECTED/,
    /Loading failed for the module with source/,
    /WebKit encountered an internal error/,
  );
  await page.goto('/explore');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  // The catalogue of purposes is folded away on a phone, but open at this width.
  await page
    .getByRole('navigation', { name: 'Browse by purpose' })
    .getByRole('link', { name: 'Media' })
    .click();
  await expect(page.getByRole('heading', { name: 'The homelabs didn’t load' })).toBeVisible({
    timeout: 2000,
  });
  await expect(page.getByText('Loading the page')).toBeHidden();
});
