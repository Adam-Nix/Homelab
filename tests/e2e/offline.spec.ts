import { type Page, expect } from '@playwright/test';
import {
  goOffline,
  holdingProxy,
  openControlled,
  savedEntries,
  savedPaths,
  setOffline,
  signIn,
  signOut,
  test,
} from './pwa-server';

/** The answer that nobody is signed in. It can be saved again after signing out, and is about no one. */
const saysNobody = ({ path, body }: { path: string; body: string }) =>
  path === '/v1/session' && body.startsWith('{"person":null,"role":"visitor","csrfToken":""');

/** A page drawn for a visitor, going by the session written into it. Nobody's name is in it either. */
const forNobody = ({ cache, body }: { cache: string; body: string }) =>
  cache === 'private-pages' &&
  body.includes(String.raw`\"role\",\"visitor\",\"csrfToken\",\"\"`) &&
  !/mara/i.test(body);

const privateOnes = async (page: Parameters<typeof savedEntries>[0]) =>
  (await savedEntries(page)).filter(
    (one) =>
      one.cache.startsWith('private-') &&
      one.cache !== 'private-account' &&
      !saysNobody(one) &&
      !forNobody(one),
  );

/** The saved answer about who is here. A visitor's can be there before the sign-in one is. */
const savedSession = async (page: Parameters<typeof savedEntries>[0]) =>
  (await savedEntries(page)).find(({ path }) => path === '/v1/session')?.body ?? '';

test('a rack you looked at opens with no connection and says it is a saved copy', async ({
  page,
  context,
  own,
}) => {
  await openControlled(page, '/help');
  await page.goto('/@mara');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mara');
  await expect.poll(() => savedPaths(page)).toContain('private-racks /v1/racks/mara');
  await goOffline(context, own);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mara');
  await expect(page.getByText('You’re offline. Some pages won’t open')).toBeVisible();
  await page.getByRole('button', { name: /Immich/ }).click();
  await expect(page).toHaveURL(/app=/);
});

const savedLine = 'You’re looking at a page saved on this device on';

test('a saved page says so until you move on, and a fresh one never does', async ({ page, context, own }) => {
  // A device clock running fast says nothing about where a page came from.
  await page.addInitScript(() => {
    const later = performance.timeOrigin + 600_000;
    Object.defineProperty(performance, 'timeOrigin', { get: () => later });
  });
  await openControlled(page, '/help');
  await page.goto('/@mara');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mara');
  await expect(page.getByText(savedLine)).toBeHidden();
  await expect.poll(() => savedPaths(page)).toContain('private-rack-pages /@mara');
  await goOffline(context, own);

  await page.reload();
  await expect(page.getByText(savedLine)).toBeVisible();
  await expect(page.locator('head meta[name="saved-at"]')).toHaveCount(1);
  await page.getByRole('contentinfo').getByRole('link', { name: 'Help' }).click();
  await expect(page).toHaveURL('/help');
  await expect(page.getByText(savedLine)).toBeHidden();
});

test('a saved rack says it is a copy only once', async ({ page, context, own }) => {
  await openControlled(page, '/help');
  await page.goto('/@mara');
  await expect.poll(() => savedPaths(page)).toContain('private-racks /v1/racks/mara');
  await goOffline(context, own);
  // Old enough that the rack is asked for again, and answered from the copy.
  await page.addInitScript(() => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + 120_000;
  });
  await page.reload();
  await expect(page.getByText('You’re looking at a saved copy from')).toBeVisible();
  const said = page.getByText(/saved copy|page saved on this device|out of date/);
  await expect(said.filter({ visible: true })).toHaveCount(1);
});

test('the offline page knows you are signed in', async ({ page, context, own }) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedSession(page)).toContain('"handle":"mara"');
  await goOffline(context, own);
  await page.goto('/want-to-try');
  await expect(page).toHaveURL(/\/offline/);
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My homelab' }),
  ).toBeVisible();
});

test('the offline page is not taken as signing out, and a waiting edit is still sent', async ({
  page,
  context,
  own,
}) => {
  const proxy = await holdingProxy(own.url);
  const away = () => page.evaluate(() => localStorage.getItem('homelab:signed-out'));
  await openControlled(page, `${proxy.url}/help`);
  await signIn(page, 'mara');
  await page.goto(`${proxy.url}/my-homelab`);
  await expect.poll(() => savedPaths(page)).toContain('private-pages /my-homelab');
  await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/rack');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('homelab:account'))).toBe('mara');

  proxy.cut(true);
  await setOffline(context, true);
  await page.getByRole('button', { name: /Immich/ }).click();
  await page.getByRole('textbox', { name: 'Why I run it' }).fill('Written with no signal');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('It will be sent later.')).toBeVisible();

  await page.goto(`${proxy.url}/never-opened`);
  await expect(page).toHaveURL(/\/offline/);
  // The saved session answers, so the page has had its say about who is here.
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My homelab' }),
  ).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await away()).toBeNull();
  expect(await savedPaths(page)).toEqual(
    expect.arrayContaining(['private-pages /my-homelab', 'private-data /v1/me/rack']),
  );
  await page.goto(`${proxy.url}/my-homelab`);
  await expect(page.getByRole('button', { name: /Immich/ })).toBeVisible();
  await expect(page.getByText('1 change waiting to be sent')).toBeVisible();

  // Back online while on the offline page, where nothing else would send it.
  await page.goto(`${proxy.url}/never-opened`);
  await expect(page).toHaveURL(/\/offline/);
  // The connection is often poor just as it returns: here the first question about who is
  // signed in gets no answer in time, and the worker answers it from the saved copy.
  void proxy.hold('/v1/session');
  proxy.cut(false);
  await setOffline(context, false);
  // Asked of the server itself, not through the page, where the worker could answer.
  const onServer = async () => (await context.request.get(`${proxy.url}/v1/me/rack`)).text();
  await expect.poll(onServer, { timeout: 20_000 }).toContain('Written with no signal');

  // A real sign-out still clears it.
  await signOut(page);
  await page.goto(`${proxy.url}/help`);
  await expect.poll(away).toBe('yes');
  expect(await privateOnes(page)).toEqual([]);
  proxy.close();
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mara');
});

test('the saved offline page takes on an address without a fault', async ({ page, context, own }) => {
  const faults: string[] = [];
  page.on('pageerror', (error) => faults.push(error.message));
  await openControlled(page, '/help');
  await goOffline(context, own);
  await page.goto('/apps/immich');
  // Only there once the page is live, so any mismatch has been reported by now.
  await expect(page.getByRole('link', { name: 'Try that page again' })).toHaveAttribute(
    'href',
    '/apps/immich',
  );
  expect(faults).toEqual([]);
});

test('your own rack is saved once you are signed in, before you open it', async ({ page }) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/rack');
  await expect.poll(() => savedPaths(page)).toContain('private-pages /my-homelab');
});

test('the address your own pages had before leads to them, with and without a connection', async ({
  page,
  context,
  own,
}) => {
  // The site itself, before there is a worker.
  const moved = await page.request.get(`${own.url}/my-rack/add?from=link`, { maxRedirects: 0 });
  expect(moved.status()).toBe(301);
  expect(moved.headers().location).toBe('/my-homelab/add?from=link');

  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-pages /my-homelab');
  await goOffline(context, own);
  await page.goto('/my-rack');
  await expect(page).toHaveURL('/my-homelab');
  await expect(page.getByRole('heading', { level: 1, name: 'Your homelab' })).toBeVisible();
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

/** A change made from inside the page, with the session’s token and the rack’s version. */
const change = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async ([verb, address, sent]) => {
      const { csrfToken } = (await (await fetch('/v1/session')).json()) as { csrfToken: string };
      const headers: Record<string, string> = {
        'X-CSRF-Token': csrfToken,
        'Content-Type': 'application/json',
      };
      if (address.startsWith('/v1/me/rack')) {
        headers['If-Match'] = (await fetch('/v1/me/rack')).headers.get('ETag') ?? '';
      }
      try {
        const response = await fetch(address, { method: verb, headers, body: sent ?? null });
        return response.status;
      } catch {
        return 0;
      }
    },
    [method, path, body === undefined ? undefined : JSON.stringify(body)] as const,
  );

test('the offline page never links away from the site', async ({ page }) => {
  await page.goto('/offline?from=%2F..%2F%2Fevil.example%2Flogin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Without a connection');
  await expect(page.locator('a[href*="evil.example"]')).toHaveCount(0);
});

test('a late session reply does not bring back a signed-out session', async ({ page, own }) => {
  const proxy = await holdingProxy(own.url);
  await openControlled(page, `${proxy.url}/help`);
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-pages /my-homelab');
  // Read first: the next session answer is the one that is held back.
  const { csrfToken } = await page.evaluate(
    async () => (await (await fetch('/v1/session')).json()) as { csrfToken: string },
  );
  const answered = proxy.hold('/v1/session');
  await page.evaluate(async () => {
    (await navigator.serviceWorker.ready).active?.postMessage({ type: 'check-account' });
  });
  const deliver = await answered;
  await page.evaluate(async (token) => {
    await fetch('/v1/session', { method: 'DELETE', headers: { 'X-CSRF-Token': token } });
  }, csrfToken);
  deliver();
  await page.waitForTimeout(800);
  expect((await savedEntries(page)).filter(({ body }) => body.includes('"handle":"mara"'))).toEqual([]);
  proxy.close();
});

test('no saved copy holds the token that guards changes', async ({ page }) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-pages /my-homelab');
  await expect.poll(() => savedSession(page)).toContain('"handle":"mara"');
  await page.goto('/about');
  await expect.poll(() => savedPaths(page)).toContain('private-pages /about');
  const token = await page.evaluate(
    async () => ((await (await fetch('/v1/session')).json()) as { csrfToken: string }).csrfToken,
  );
  expect(token.length).toBeGreaterThan(10);
  const holding = (await savedEntries(page)).filter(({ body }) => body.includes(token));
  expect(holding.map((one) => one.path)).toEqual([]);
});

test('a rack made private leaves a visitor’s device', async ({ page, context, own, browser }) => {
  const owner = await (await browser.newContext({ baseURL: own.url })).newPage();
  await openControlled(owner, '/help');
  await signIn(owner, 'mara');

  await openControlled(page, '/help');
  await page.goto('/@mara');
  await expect.poll(() => savedPaths(page)).toContain('private-racks /v1/racks/mara');
  const first = async () =>
    (await savedEntries(page)).find((one) => one.path === '/v1/racks/mara')?.body ?? '';
  const before = await first();

  // A change by the owner reaches the saved data on the next visit.
  expect(await change(owner, 'PATCH', '/v1/me/rack', { finish: 'beige' })).toBe(200);
  await page.reload();
  await expect.poll(first).not.toBe(before);

  expect(await change(owner, 'PATCH', '/v1/me/rack', { visibility: 'private' })).toBe(200);
  await page.reload();
  await expect.poll(async () => (await savedPaths(page)).join()).not.toMatch(/mara/);
  await goOffline(context, own);
  await page.goto('/offline');
  await expect(page.getByText('No homelabs are saved on this device yet.')).toBeVisible();
  await owner.context().close();
});

test('with storage full, changes and signing out still answer', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test shrink the storage.');
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/rack');
  const devtools = await context.newCDPSession(page);
  await devtools.send('Storage.overrideQuotaForOrigin', {
    origin: new URL(page.url()).origin,
    quotaSize: 1,
  });
  const read = (path: string) =>
    page.evaluate(
      (address) =>
        fetch(address).then(
          (r) => r.status,
          () => 0,
        ),
      path,
    );
  expect(await read('/v1/session')).toBe(200);
  expect(await change(page, 'PATCH', '/v1/me/rack', { finish: 'beige' })).toBe(200);
  expect(await change(page, 'DELETE', '/v1/session')).toBe(204);
});

test('a slow network never shows the state before your own change', async ({ page, own }) => {
  const proxy = await holdingProxy(own.url);
  await openControlled(page, `${proxy.url}/help`);
  await signIn(page, 'mara');
  await page.reload();
  const read = (path: string) => page.evaluate(async (a) => (await fetch(a)).text(), path);
  await read('/v1/me/settings');
  await read('/v1/racks/rowan');
  await expect.poll(() => savedPaths(page)).toContain('private-racks /v1/racks/rowan');

  expect(await change(page, 'PATCH', '/v1/me/settings', { notifications: { followed: false } })).toBe(200);
  expect(await change(page, 'PUT', '/v1/me/following/people/rowan')).toBe(200);
  proxy.slow('/v1/me/settings', 6000);
  proxy.slow('/v1/racks/rowan', 6000);
  expect(await read('/v1/me/settings')).toContain('"followed":false');
  expect(await read('/v1/racks/rowan')).toContain('"isFollowing":true');
  proxy.close();
});

test('saved pages come back after a change of yours, as they are after it', async ({
  page,
  context,
  own,
}) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.goto('/my-homelab/preview');
  await page.goto('/@mara');
  await page.goto('/settings');
  await page.goto('/about');
  const pages = [
    'private-pages /my-homelab/preview',
    'private-rack-pages /@mara',
    'private-pages /settings',
    'private-pages /about',
  ];
  await expect.poll(() => savedPaths(page)).toEqual(expect.arrayContaining(pages));

  expect(await change(page, 'PATCH', '/v1/me/settings', { bio: 'Written just now' })).toBe(200);
  expect(await savedPaths(page)).not.toContain('private-pages /about');
  await expect.poll(() => savedPaths(page), { timeout: 15_000 }).toEqual(expect.arrayContaining(pages));
  await goOffline(context, own);
  await page.goto('/my-homelab/preview');
  await expect(page.getByText('Written just now')).toBeVisible();
});

test('an invite code is neither kept nor repeated', async ({ page, context, own }) => {
  await openControlled(page, '/help');
  await page.goto('/join/SECRETCODE1');
  await page.goto('/help');
  expect((await savedPaths(page)).join()).not.toContain('SECRETCODE1');
  await goOffline(context, own);
  await page.goto('/join/SECRETCODE1');
  await expect(page).toHaveURL('/offline');
});

test('the page can ask the worker to forget, and hears back', async ({ page }) => {
  await openControlled(page, '/help');
  await signIn(page, 'mara');
  await page.reload();
  await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/rack');
  const confirmed = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = ({ data }) => resolve(data);
        setTimeout(() => resolve('no reply'), 2000);
        navigator.serviceWorker.controller?.postMessage({ type: 'forget-account' }, [port2]);
      }),
  );
  expect(confirmed).toBe(true);
  expect((await privateOnes(page)).map((one) => one.path)).toEqual([]);
});

/** Her rack as her own editor lists it. Another person's has another name. */
const herRack = (page: Page) => page.getByRole('list', { name: /What Mara runs/ });

/** What only Mara may see on the two pages the Back test goes back to. */
const marasOwn = (page: Page) =>
  page.getByText('mara@example.test').or(page.getByRole('button', { name: /Immich/ }));

for (const workers of ['allow', 'block'] as const) {
  for (const next of [null, 'rowan']) {
    test(`Back after signing out shows nothing of hers (workers ${workers}, then ${next ?? 'nobody'})`, async ({
      browser,
      own,
    }) => {
      const context = await browser.newContext({ baseURL: own.url, serviceWorkers: workers });
      const page = await context.newPage();
      if (workers === 'allow') await openControlled(page, '/help');
      else await page.goto('/help');
      await signIn(page, 'mara');
      await page.goto('/my-homelab');
      await expect(marasOwn(page).first()).toBeVisible();
      await page.goto('/settings');
      await expect(marasOwn(page).first()).toBeVisible();
      await page.goto('/about');

      await signOut(page);
      if (next) await signIn(page, next);
      await page.goBack();
      await expect(page).toHaveURL('/settings');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(marasOwn(page)).toHaveCount(0);
      await page.goBack();
      await expect(page).toHaveURL('/my-homelab');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(herRack(page)).toHaveCount(0);
      await context.close();
    });
  }
}

for (const next of [null, 'rowan']) {
  test(`a page the browser kept alive is loaded again once it is not hers (then ${next ?? 'nobody'})`, async ({
    playwright,
    browserName,
    own,
  }) => {
    // Playwright turns Chromium's back/forward cache off unless told not to.
    const kept = browserName === 'chromium';
    const browser = await playwright[browserName].launch(
      kept ? { channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache'] } : {},
    );
    const page = await browser.newPage({ baseURL: own.url });
    await page.addInitScript(() => {
      window.addEventListener('pageshow', (event) => {
        if (event.persisted) sessionStorage.setItem('came-back-alive', 'yes');
      });
    });
    await openControlled(page, '/help');
    await signIn(page, 'mara');
    await page.goto('/my-homelab');
    await expect(page.getByRole('button', { name: /Immich/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('homelab:account'))).toBe('mara');
    await page.goto('/about');
    await signOut(page);
    if (next) await signIn(page, next);
    if (next) {
      // What the new person's first page writes down. Writing it here keeps Chromium's copy of
      // the old page alive: a message from another page would make it throw the copy away.
      await page.evaluate((handle) => localStorage.setItem('homelab:account', handle), next);
    } else {
      // A fresh page hears that nobody is signed in and puts the device in order.
      await page.goto('/help');
      await expect.poll(() => page.evaluate(() => localStorage.getItem('homelab:signed-out'))).toBe('yes');
    }
    // A page brought back alive fires no load event, so only the address is waited for.
    // In one step, and without waiting: a page brought back alive fires no load event.
    await page.evaluate((steps) => history.go(steps), next ? -1 : -2);
    await expect(page).toHaveURL('/my-homelab');
    if (kept) {
      const cameBack = () => page.evaluate(() => sessionStorage.getItem('came-back-alive')).catch(() => null);
      await expect.poll(cameBack).toBe('yes');
    }
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(herRack(page)).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-away');
    await browser.close();
  });
}

const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true });

const title = (page: Page) => page.getByRole('heading', { level: 1 });

for (const [name, path, answer, heading] of [
  ['Want to try', '/want-to-try', '/v1/me/wants', 'Want to try'],
  ['Weekly roundup', '/roundup', '/v1/me/roundup', 'Weekly roundup'],
] as const) {
  test(`${path} opened at its address opens again by its link with no connection`, async ({
    page,
    context,
    own,
  }) => {
    await openControlled(page, '/help');
    await signIn(page, 'mara');
    await page.goto(path);
    await expect(title(page)).toHaveText(heading);
    await nav(page, 'My homelab').click();
    await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/rack');
    await expect.poll(() => savedPaths(page)).toContain(`private-data ${answer}`);
    await goOffline(context, own);
    await nav(page, name).click();
    await expect(title(page)).toHaveText(heading);
  });

  test(`${path} reached only by its link loads again with no connection`, async ({ page, context, own }) => {
    await openControlled(page, '/help');
    await signIn(page, 'mara');
    await page.goto('/my-homelab');
    await nav(page, name).click();
    await expect(page).toHaveURL(path);
    await expect(title(page)).toHaveText(heading);
    await expect.poll(() => savedPaths(page)).toContain(`private-pages ${path}`);
    await goOffline(context, own);
    await page.reload();
    await expect(page).toHaveURL(path);
    await expect(title(page)).toHaveText(heading);
  });
}

test('a rack reached through Explore loads again with no connection, and goes on signing out', async ({
  page,
  context,
  own,
}) => {
  await openControlled(page, '/help');
  await signIn(page, 'rowan');
  await page.goto('/my-homelab');
  await nav(page, 'Explore').click();
  await page.getByRole('link', { name: 'Greta', exact: true }).first().click();
  await expect(title(page)).toHaveText('Greta');
  await expect.poll(() => savedPaths(page)).toContain('private-rack-pages /@greta');
  await goOffline(context, own);
  await page.reload();
  await expect(title(page)).toHaveText('Greta');
  await context.setOffline(false);
  await own.start();
  await signOut(page);
  await expect.poll(() => privateOnes(page)).toEqual([]);
});
