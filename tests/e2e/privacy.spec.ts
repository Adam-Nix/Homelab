import type { BrowserContext, Page } from '@playwright/test';
import { allow, allowStatus, expect, test } from '../support/fixtures';
import { baseURL } from '../support/base-url';
import { hydrated } from '../support/hydrated';

const headers = { origin: baseURL };
let made = 0;

/** A new account with a public rack that lists a password manager, so no sample rack changes. */
async function newOwner(page: Page, context: BrowserContext) {
  made += 1;
  const handle = `pv-${Date.now().toString(36)}-${String(made)}`;
  const email = `${handle}@example.test`;
  const api = context.request;
  const signUp = { displayName: 'Privacy Person', handle };
  await api.post('/v1/auth/email-links', { data: { email, signUp }, headers });
  const outbox = await api.get(`/v1/mock/outbox?email=${encodeURIComponent(email)}`);
  const { link } = (await outbox.json()) as { link: string };
  const token = new URL(link, baseURL).searchParams.get('token');
  await api.post('/v1/auth/email-links/use', { data: { token }, headers });
  await page.goto('/welcome');
  await hydrated(page);
  await page.getByRole('button', { name: 'Vaultwarden' }).click();
  await expect(page.getByRole('button', { name: 'Make my homelab link-only' })).toBeVisible();
}

const linkOnly = (page: Page) => page.getByRole('button', { name: 'Make my homelab link-only' });
const done = (page: Page) => page.getByText('Your homelab is now only for people with your private link.');
const stillPublic = (page: Page) => page.getByText('Your homelab stays public until it is.');

test('link-only is not called done until the service has it', async ({ page, context }) => {
  allow(
    context,
    /ERR_INTERNET_DISCONNECTED|OfflineError|Failed to fetch|NetworkError|Load failed|WebKit encountered an internal error/,
  );
  await newOwner(page, context);
  await page.goto('/my-homelab');
  await page.waitForLoadState('networkidle');
  await hydrated(page);
  await context.setOffline(true);
  await linkOnly(page).click();
  await expect(stillPublic(page)).toBeVisible();
  await expect(done(page)).toBeHidden();
  await context.setOffline(false);
  await expect(done(page)).toBeVisible({ timeout: 15_000 });
});

test('after the session has ended, settings says so and shows the way in', async ({ page, context }) => {
  allowStatus(context, 401);
  await newOwner(page, context);
  await page.goto('/settings');
  await page.waitForLoadState('networkidle');
  await hydrated(page);
  await context.clearCookies();
  await linkOnly(page).click();
  const section = page.getByRole('region', { name: 'Who can see your homelab' });
  await expect(section.getByText('others still see the old setting')).toBeVisible();
  await expect(section.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(done(page)).toBeHidden();
});
