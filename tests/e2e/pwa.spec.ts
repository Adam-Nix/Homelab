import { execFileSync } from 'node:child_process';
import { appendFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { type Page, expect } from '@playwright/test';
import { type OwnServer, openControlled, savedEntries, savedPaths, test, signIn } from './pwa-server';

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

test('the update bar moves nothing and never covers what has focus', async ({ page, own }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await openControlled(page, '/help');
  await page.reload();
  const heading = page.getByRole('heading', { level: 1 });
  const before = await heading.boundingBox();
  await release(own, (file) => appendFile(file, '\n// next release\n'));
  await askForUpdate(page);
  const bar = page.locator('[data-update-bar]');
  await expect(bar).toBeVisible();
  expect(await heading.boundingBox()).toEqual(before);

  // Tall enough to scroll, with a control that starts out underneath the bar.
  await page.evaluate(() => {
    const main = document.querySelector('main');
    for (let i = 0; i < 30; i += 1) {
      const button = document.createElement('button');
      button.textContent = `Row ${i}`;
      button.style.display = 'block';
      button.style.blockSize = '44px';
      main?.append(button);
    }
  });
  for (let i = 0; i < 30; i += 1) {
    const row = page.getByRole('button', { name: `Row ${i}`, exact: true });
    await row.focus();
    const [control, covering] = [await row.boundingBox(), await bar.boundingBox()];
    expect((control?.y ?? 0) + (control?.height ?? 0), `Row ${i}`).toBeLessThanOrEqual(covering?.y ?? 0);
  }

  // Where it would take too much of the screen, it is part of the page instead.
  await page.setViewportSize({ width: 390, height: 300 });
  await expect(bar).toHaveAttribute('data-update-bar', 'page');
  await expect(bar).toHaveCSS('position', 'static');
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(bar).toHaveCSS('position', 'fixed');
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
  // The screen that receives it is your own rack's.
  await signIn(page, 'mara');
  // Posted without leaving the page, so that no screen takes the text before the test does.
  const reply = await page.evaluate(async () => {
    const form = new FormData();
    form.set(
      'text',
      'services:\n  a:\n    image: marker-7f3a/app\n    environment:\n      PASSWORD: s3cret-9c1\n',
    );
    const response = await fetch('/share-target', { method: 'POST', body: form });
    return { status: response.status, redirected: response.redirected, path: new URL(response.url).pathname };
  });
  // The server has no such action, so it would have answered 405.
  expect(reply).toEqual({ status: 200, redirected: true, path: '/share-target' });

  const take = () =>
    page.evaluate(
      () =>
        new Promise<unknown>((resolve) => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = ({ data }) => resolve(data);
          navigator.serviceWorker.controller?.postMessage({ type: 'take-shared-text' }, [port2]);
        }),
    );
  const stored = async () => (await savedEntries(page)).map((one) => one.body).join();
  // Only the image name is written down, and only until the text is taken.
  expect(await stored()).not.toContain('s3cret-9c1');
  expect(await take()).toContain('s3cret-9c1');
  expect(await take()).toBeNull();
  expect(await stored()).not.toContain('marker-7f3a');

  // As the system share sheet does it: the page that opens has the text filled in.
  await page.evaluate(() => {
    const form = document.createElement('form');
    Object.assign(form, { method: 'post', action: '/share-target', enctype: 'multipart/form-data' });
    const field = document.createElement('input');
    field.name = 'text';
    field.value = 'image: nginx:1';
    form.append(field);
    document.body.append(form);
    form.submit();
  });
  await expect(page).toHaveURL('/share-target');
  await expect(page.getByRole('textbox')).toHaveValue('image: nginx:1');
});

test('text shared while signed out is still there after signing in', async ({ page, context }) => {
  await openControlled(page, '/help');
  await page.evaluate(async () => {
    const form = new FormData();
    form.set('text', 'services:\n  a:\n    image: nginx:1\n');
    await fetch('/share-target', { method: 'POST', body: form });
  });
  // As a browser does when the app is left alone while you fetch the e-mail.
  const devtools = await context.newCDPSession(page);
  await devtools.send('ServiceWorker.enable');
  await devtools.send('ServiceWorker.stopAllWorkers');
  await signIn(page, 'mara');
  await page.goto('/share-target');
  await expect(page.getByRole('textbox')).toHaveValue('services:\n  app1:\n    image: nginx:1\n');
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
