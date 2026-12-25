import { type Locator, type Page, expect } from '@playwright/test';

/**
 * Opens the sign-in link that was just asked for. In practice mode the page shows it. The real
 * service has no such panel, so there the test reads it from the outbox, as from a mailbox.
 */
export async function openSentLink(
  page: Page,
  email: string,
  press: (link: Locator) => Promise<void> = (link) => link.click(),
) {
  if (!process.env.E2E_DATABASE_URL) {
    await press(page.getByRole('link', { name: 'Open the sign-in link' }));
    return;
  }
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const outbox = await page.request.get(`/v1/mock/outbox?email=${encodeURIComponent(email)}`);
  const { link } = (await outbox.json()) as { link: string };
  await page.goto(link);
  await page.waitForLoadState('networkidle');
}
