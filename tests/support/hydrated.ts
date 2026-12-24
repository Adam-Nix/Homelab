import type { Page } from '@playwright/test';

/**
 * Waits until the script has taken over the server's HTML. A quiet network is
 * not enough: files the service worker hands out do not count as traffic. React
 * leaves a key on every element it has taken over. What waits for data is taken
 * over later than the page around it, so name something inside to wait for that.
 */
export async function hydrated(page: Page, inside = 'main') {
  await page.waitForFunction((selector) => {
    const node = document.querySelector(selector);
    return node !== null && Object.keys(node).some((key) => key.startsWith('__react'));
  }, inside);
}
