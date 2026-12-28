/**
 * The site at an address like http://192.168.1.11:30300, which is how a home network first reaches
 * it. Browsers leave several features out there. `localhost` counts as secure, so no other test
 * would notice that one of them is needed.
 */
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { baseURL } from '../support/base-url';
import { allow, expect, test } from '../support/fixtures';
import { openSentLink } from '../support/sent-link';

const machine = Object.values(networkInterfaces())
  .flat()
  .find((one) => one?.family === 'IPv4' && !one.internal)?.address;

test('someone can join, fill their rack and leave without https', async ({ page, context }) => {
  expect(machine, 'this computer has to be on a network').toBeTruthy();
  const site = `http://${machine}:${new URL(baseURL).port}`;
  // Said of a header that only means something over https.
  allow(context, /Cross-Origin-Opener-Policy/);
  // Safari, when a page change cuts short a request to our own server. See `harmless` in console.ts.
  allow(context, new RegExp(`^/${machine}:\\d+/\\S+ due to access control checks`));

  await page.goto(`${site}/sign-up`);
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => isSecureContext)).toBe(false);
  const handle = `h-${randomBytes(4).toString('hex')}`;
  await page.getByRole('textbox', { name: 'Display name' }).fill('Plain Person');
  await page.getByRole('textbox', { name: 'Handle' }).fill(handle);
  await page.getByRole('textbox', { name: 'Email address' }).fill(`${handle}@example.test`);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await openSentLink(page, `${handle}@example.test`);
  await page.getByRole('button', { name: 'Finish signing in' }).click();

  const apps = page.getByRole('list', { name: 'Common apps' });
  for (const name of ['Jellyfin', 'Pi-hole']) {
    await apps.getByRole('button', { name }).click();
    await expect(apps.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.getByText('2 apps in your homelab.', { exact: true })).toBeVisible();

  await page.goto(`${site}/my-homelab/add`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Type it in yourself' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Backup script');
  await page.getByRole('button', { name: 'Use this app' }).click();
  await page.getByRole('button', { name: 'Add to homelab' }).click();
  await expect(page.getByText('Backup script is at the top of your homelab.')).toBeVisible();

  await page.goto(`${site}/my-homelab`);
  await page.waitForLoadState('networkidle');
  const rack = page.getByRole('list', { name: / runs, 3 apps$/ });
  await rack.getByRole('button', { name: /^Pi-hole ?, / }).click();
  await page.getByRole('textbox', { name: 'Why I run it' }).fill('Quietens the adverts');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect
    .poll(async () => (await page.request.get(`${site}/v1/me/rack`)).text())
    .toContain('Quietens the adverts');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  await page.waitForLoadState('networkidle');
  await rack.getByRole('button', { name: /^Pi-hole ?, / }).click();
  await expect(page.getByRole('textbox', { name: 'Why I run it' })).toHaveValue('Quietens the adverts');

  await page.goto(`${site}/invite`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText(/copy it yourself/)).toBeVisible();

  await page.goto(`${site}/settings`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect
    .poll(async () => (await (await page.request.get(`${site}/v1/session`)).json()) as unknown)
    .toMatchObject({ role: 'visitor' });
});
