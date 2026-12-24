import { execFileSync } from 'node:child_process';
import { appendFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { type Page, expect } from '@playwright/test';
import { type OwnServer, openControlled, savedPaths, test } from './pwa-server';

// The developer tools used here are Chromium’s, and only its full headless mode shows notifications.
test.use({ channel: 'chromium' });
test.skip(({ browserName }) => browserName !== 'chromium');

/** Changes the worker and restarts the server, as a new release would. */
async function release(own: OwnServer, change: (file: string) => Promise<unknown>) {
  await own.stop();
  const file = path.join(own.client, 'sw.js');
  await change(file);
  await Promise.all([rm(`${file}.br`, { force: true }), rm(`${file}.gz`, { force: true })]);
  await own.start();
}

const askForUpdate = (page: Page) =>
  page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());

test('the app can be installed', async ({ page, context, request }) => {
  await openControlled(page, '/help');
  const response = await request.get('/manifest.webmanifest');
  expect(response.headers()['content-type']).toContain('application/manifest+json');
  const manifest = (await response.json()) as {
    name: string;
    start_url: string;
    display: string;
    icons: { src: string; sizes: string; purpose?: string }[];
    shortcuts: { icons: { src: string }[] }[];
    screenshots: { src: string; sizes: string; form_factor: string }[];
    share_target: { method: string };
  };
  expect(manifest).toMatchObject({ name: 'Homelab', display: 'standalone' });
  expect(manifest.share_target.method).toBe('POST');
  expect(new Set(manifest.screenshots.map((one) => one.form_factor))).toEqual(new Set(['narrow', 'wide']));

  const pictures = [
    ...manifest.icons,
    ...manifest.screenshots,
    ...manifest.shortcuts.flatMap((one) => one.icons),
  ];
  for (const picture of pictures) {
    const reply = await request.get(picture.src);
    expect(reply.status(), picture.src).toBe(200);
    if ('sizes' in picture && typeof picture.sizes === 'string') {
      const body = await reply.body();
      // Width and height sit at fixed places in a PNG's first block.
      expect(`${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`, picture.src).toBe(picture.sizes);
    }
  }

  const devtools = await context.newCDPSession(page);
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
  // A private test profile can never install; nothing else may be wrong.
  expect(installabilityErrors.map((one) => one.errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
});

test('a new version waits to be asked for, and typing is not lost without a warning', async ({
  page,
  own,
}) => {
  await openControlled(page, '/help');
  await page.reload();
  const other = await page.context().newPage();
  await openControlled(other, '/about');
  await other.evaluate(() => Object.assign(window, { untouched: true }));

  await release(own, (file) => appendFile(file, '\n// next release\n'));
  await page.evaluate(() => Object.assign(window, { untouched: true }));
  await askForUpdate(page);
  const notice = page.getByText('A new version is ready.');
  await expect(notice).toBeVisible();
  expect(await page.evaluate(() => 'untouched' in window)).toBe(true);

  await page.evaluate(() => {
    const field = document.createElement('textarea');
    field.setAttribute('aria-label', 'Draft');
    document.querySelector('main')?.append(field);
  });
  await page.getByRole('textbox', { name: 'Draft' }).fill('half a thought');
  await page.getByRole('button', { name: 'Reload now' }).click();
  await expect(page.getByText('You’ve typed something that isn’t saved.')).toBeVisible();
  expect(await page.evaluate(() => 'untouched' in window)).toBe(true);

  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Reload and lose it' }).click();
  await reloaded;
  expect(await page.evaluate(() => 'untouched' in window)).toBe(false);
  await expect(notice).toBeHidden();
  // Scripts of the last release stay on hand for tabs that are still running it.
  expect(
    await page.evaluate(async () => (await (await caches.open('previous-assets')).keys()).length),
  ).toBeGreaterThan(0);
  // The other tab was not reloaded under its reader.
  expect(await other.evaluate(() => 'untouched' in window)).toBe(true);
});

test('“Later” puts the new version away', async ({ page, own }) => {
  await openControlled(page, '/help');
  await page.reload();
  await release(own, (file) => appendFile(file, '\n// next release\n'));
  await askForUpdate(page);
  await page.getByRole('button', { name: 'Later' }).click();
  await expect(page.getByText('A new version is ready.')).toBeHidden();
});

test('the switch-off build removes the worker and everything it saved', async ({ page, own }) => {
  await openControlled(page, '/help');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-pages /help');

  execFileSync(process.execPath, ['scripts/build-service-worker.ts'], {
    env: { ...process.env, SW_OFF: '1', CLIENT_DIR: own.client },
  });
  await release(own, () => Promise.resolve());
  await askForUpdate(page);
  await expect
    .poll(() =>
      page.evaluate(async () => ({
        workers: (await navigator.serviceWorker.getRegistrations()).length,
        caches: (await caches.keys()).length,
      })),
    )
    .toEqual({ workers: 0, caches: 0 });
});

test('shared text is handed to the page once and never reaches the server', async ({ page }) => {
  await openControlled(page, '/help');
  const posted: number[] = [];
  page.on('response', (response) => {
    if (response.request().method() !== 'POST') return;
    if (new URL(response.url()).pathname === '/share-target') posted.push(response.status());
  });
  await page.evaluate(() => {
    const form = document.createElement('form');
    Object.assign(form, { method: 'post', action: '/share-target', enctype: 'multipart/form-data' });
    const field = document.createElement('textarea');
    field.name = 'text';
    field.value = 'image: marker-7f3a/app';
    form.append(field);
    document.body.append(form);
    // As the system's share sheet does it: with no referrer.
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.append(meta);
    form.submit();
  });
  await expect(page).toHaveURL('/share-target');
  // The server has no such action, so it would have answered 405.
  expect(posted).toEqual([303]);

  const take = () =>
    page.evaluate(
      () =>
        new Promise<unknown>((resolve) => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = ({ data }) => resolve(data);
          navigator.serviceWorker.controller?.postMessage({ type: 'take-shared-text' }, [port2]);
        }),
    );
  // The page's own code may already have asked; if so it got the text and it is gone.
  const first = await take();
  expect([null, 'image: marker-7f3a/app']).toContain(first);
  expect(await take()).toBeNull();
  const stored = await page.evaluate(async () => {
    let text = JSON.stringify(localStorage) + JSON.stringify(sessionStorage);
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) text += (await (await cache.match(request))?.text()) ?? '';
    }
    return text;
  });
  expect(stored).not.toContain('marker-7f3a');
});

test('a pushed message shows fixed wording and ignores anything else', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  const devtools = await context.newCDPSession(page);
  let registrationId = '';
  devtools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
    registrationId = registrations[0]?.registrationId ?? registrationId;
  });
  await devtools.send('ServiceWorker.enable');
  await openControlled(page, '/help');
  await expect.poll(() => registrationId).not.toBe('');
  const origin = new URL(page.url()).origin;
  const push = (data: string) =>
    devtools.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data });

  await push('{"kind":"nonsense","body":"private words"}');
  await push('not json');
  await push('{"kind":"followed","url":"https://elsewhere.example","body":"private words"}');
  const shown = () =>
    page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return (await registration.getNotifications()).map(({ body, data }) => ({
        body,
        data: data as unknown,
      }));
    });
  await expect.poll(shown).toEqual([{ body: 'Someone followed you.', data: { path: '/notifications' } }]);
});
