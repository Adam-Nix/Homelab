import { expect } from '@playwright/test';
import {
  goOffline,
  holdingProxy,
  openControlled,
  savedEntries,
  savedPaths,
  signIn,
  signOut,
  test,
} from './pwa-server';

const privateOnes = async (page: Parameters<typeof savedEntries>[0]) =>
  (await savedEntries(page)).filter(
    ({ cache }) => cache.startsWith('private-') && cache !== 'private-account',
  );

test('a rack you looked at opens with no connection and says it is a saved copy', async ({
  page,
  context,
  own,
}) => {
  await openControlled(page, '/help');
  await page.goto('/@mara');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mara’s rack');
  await expect.poll(() => savedPaths(page)).toContain('private-racks /v1/racks/mara');
  await goOffline(context, own);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mara’s rack');
  await expect(page.getByText('You’re offline. Some of this may be out of date')).toBeVisible();
  await page.getByRole('button', { name: /Immich/ }).click();
  await expect(page).toHaveURL(/app=/);
});

test('a saved page says when it was saved', async ({ page, context, own }) => {
  await openControlled(page, '/help');
  await page.goto('/@mara');
  await expect.poll(() => savedPaths(page)).toContain('private-rack-pages /@mara');
  await goOffline(context, own);
  // Two minutes later, by the page's clock.
  await page.addInitScript(() => {
    const later = performance.timeOrigin + 120_000;
    Object.defineProperty(performance, 'timeOrigin', { get: () => later });
  });
  await page.reload();
  await expect(page.getByText('You’re looking at a page saved on this device on')).toBeVisible();
});

test('an unknown page offline opens the offline page, which leads to saved racks', async ({
  page,
  context,
  own,
}) => {
  await openControlled(page, '/help');
  await page.goto('/@mara');
  await expect.poll(() => savedPaths(page)).toContain('private-racks /v1/racks/mara');
  await goOffline(context, own);

  await page.goto('/about');
  await expect(page).toHaveURL('/offline?from=%2Fabout');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Without a connection');
  await expect(page.getByRole('link', { name: 'Try that page again' })).toHaveAttribute('href', '/about');

  await page.getByRole('link', { name: 'Mara', exact: false }).first().click();
  await expect(page).toHaveURL('/@mara');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mara’s rack');
});

test('your own rack is saved once you are signed in, before you open it', async ({ page }) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/rack');
  await expect.poll(() => savedPaths(page)).toContain('private-pages /my-rack');
});

test('signing out clears everything kept about you', async ({ page }) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.goto('/@mara');
  await expect.poll(async () => (await privateOnes(page)).length).toBeGreaterThan(2);

  await signOut(page);
  expect(await privateOnes(page)).toEqual([]);
});

test('one account never gets another’s saved copy', async ({ page, context, own }) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await page.evaluate(() => fetch('/v1/me/settings'));
  await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/settings');

  // Signing in over the top, without signing out first.
  await signIn(page, 'rowan');
  const left = await privateOnes(page);
  expect(left.filter(({ body }) => body.includes('mara@example.test'))).toEqual([]);
  expect(left.map((one) => one.path)).not.toContain('/v1/me/settings');

  await goOffline(context, own);
  const settings = await page.evaluate(() =>
    fetch('/v1/me/settings').then(
      (response) => response.text(),
      () => 'no answer',
    ),
  );
  expect(settings).toBe('no answer');
});

test('a reply that arrives after signing out is not kept', async ({ page, own }) => {
  const proxy = await holdingProxy(own.url);
  await openControlled(page, `${proxy.url}/help`);
  await signIn(page, 'mara');
  const answered = proxy.hold('/v1/me/settings');
  await page.evaluate(() => {
    // Kept on the page, so the test can wait for the late reply.
    Object.assign(window, { late: fetch('/v1/me/settings').then((response) => response.status) });
  });
  const deliver = await answered;
  await signOut(page);
  deliver();
  // The page is given the reply, a real one made while signed in.
  expect(await page.evaluate(() => (window as unknown as { late: Promise<number> }).late)).toBe(200);
  await page.waitForTimeout(500);
  expect((await savedPaths(page)).join()).not.toContain('/v1/me/settings');
  proxy.close();
});

test('secrets, sign-in addresses and errors are never kept', async ({ page }) => {
  await openControlled(page, '/help');
  await signIn(page, 'rowan');
  for (const address of [
    '/auth/email?token=abcdefghijkl',
    '/@mara?key=abc',
    '/@nobody-here',
    '/moderation',
  ]) {
    await page.goto(address);
  }
  await page.evaluate(async () => {
    for (const address of [
      '/v1/moderation/reports',
      '/v1/me/export',
      '/v1/push/key',
      '/v1/racks/nobody-here',
    ]) {
      await fetch(address);
    }
  });
  await page.goto('/help');
  const paths = (await savedPaths(page)).join('\n');
  expect(paths).not.toMatch(/token=|key=|nobody-here|moderation|export|push|\/v1\/auth|\/v1\/mock/);
});
