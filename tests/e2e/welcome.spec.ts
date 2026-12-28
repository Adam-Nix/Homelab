/** The first run: quick taps on a slow connection, and the way back to where someone came from. */
import { randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';
import { allow, expect, test } from '../support/fixtures';
import { openSentLink } from '../support/sent-link';

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });

/** A new account by e-mail link, starting from the sign-up page that is open. */
async function signUp(page: Page) {
  const handle = `w-${randomBytes(4).toString('hex')}`;
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Display name' }).fill('New Person');
  await page.getByRole('textbox', { name: 'Handle' }).fill(handle);
  await page.getByRole('textbox', { name: 'Email address' }).fill(`${handle}@example.test`);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await openSentLink(page, `${handle}@example.test`);
  await page.getByRole('button', { name: 'Finish signing in' }).click();
  await expect(heading(page, 'Set up your homelab')).toBeVisible();
  return handle;
}

test.describe('a slow connection', () => {
  // The delayed replies have to come past Playwright, not the service worker.
  test.use({ serviceWorkers: 'block' });

  test('every tap counts while earlier ones are still being saved', async ({ page, context }) => {
    allow(context, /Service Worker registration blocked/);
    await page.goto('/sign-up');
    await signUp(page);
    await page.waitForLoadState('networkidle');
    await page.route('**/v1/me/rack/**', async (route) => {
      if (route.request().method() !== 'GET') await new Promise((done) => setTimeout(done, 900));
      await route.continue();
    });
    const apps = page.getByRole('list', { name: 'Common apps' });
    const tap = async (name: string) => {
      await apps.getByRole('button', { name }).click();
      await page.waitForTimeout(200);
    };
    await tap('Jellyfin');
    await tap('Immich');
    await tap('Home Assistant');
    await tap('Pi-hole');
    // Twice over before the first is saved: taken out again, and put back again.
    await tap('Immich');
    await tap('Pi-hole');
    await tap('Pi-hole');
    const chosen = ['Jellyfin', 'Home Assistant', 'Pi-hole'];
    for (const name of chosen) {
      await expect(apps.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(apps.getByRole('button', { name: 'Immich' })).toHaveAttribute('aria-pressed', 'false');
    await expect(apps.locator('[aria-busy]')).toHaveCount(0, { timeout: 20_000 });
    await page.reload();
    await expect(apps.locator('[aria-pressed="true"]')).toHaveText(chosen.map((name) => new RegExp(name)));
    await expect(page.getByText('3 apps in your homelab.')).toBeVisible();
  });
});

test('someone who came to follow a rack is offered the way back to it', async ({ page, context }) => {
  // The router fetches a page's styles before it goes there, and Safari can remark on that wait.
  allow(context, /\/assets\/\S+\.css was preloaded using link preload but not used/);
  await page.goto('/@ada');
  await page.waitForLoadState('networkidle');
  await page.getByRole('link', { name: 'Follow', exact: true }).click();
  await page.getByRole('main').getByRole('link', { name: 'Create an account' }).click();
  await signUp(page);
  for (const step of ['Carry on|Skip this step', 'Skip this step', 'Skip this step']) {
    await page.getByRole('button', { name: new RegExp(`^(${step})$`) }).click();
  }
  await page.getByRole('link', { name: 'Back to @ada' }).click();
  await expect(heading(page, 'Ada')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
});

test('a passkey sign-up from a rack is offered the way back too', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'The virtual authenticator is part of Chromium.');
  const session = await context.newCDPSession(page);
  await session.send('WebAuthn.enable');
  await session.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto(`/sign-up?next=${encodeURIComponent('/@ada')}`);
  await page.waitForLoadState('networkidle');
  const handle = `wk-${randomBytes(4).toString('hex')}`;
  await page.getByRole('textbox', { name: 'Display name' }).fill('New Person');
  await page.getByRole('textbox', { name: 'Handle' }).fill(handle);
  await page.getByRole('button', { name: 'Sign up with a passkey' }).click();
  await expect(heading(page, 'Set up your homelab')).toBeVisible();
  for (const step of [/^(Carry on|Skip this step)$/, /^Skip this step$/, /^Skip this step$/]) {
    await page.getByRole('button', { name: step }).click();
  }
  await expect(page.getByRole('link', { name: 'Back to @ada' })).toBeVisible();
});
