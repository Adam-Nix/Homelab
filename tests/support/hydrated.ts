import type { Page } from '@playwright/test';

/**
 * Waits until the script has taken over the server's HTML. A quiet network is
 * not enough: files the service worker hands out do not count as traffic. React
 * leaves a key on every element it has taken over.
 */
export async function hydrated(page: Page) {
  await page.waitForFunction(() => {
    const main = document.querySelector('main');
    return main !== null && Object.keys(main).some((key) => key.startsWith('__react'));
  });
}
