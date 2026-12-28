import type { BrowserContext, Page } from '@playwright/test';
import { allow, allowStatus, expect, forceFailure, signIn, test } from '../support/fixtures';
import { baseURL } from '../support/base-url';
import { hydrated } from '../support/hydrated';

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true };
const desktop = { viewport: { width: 1366, height: 768 } };

/** A unit's button is named after its app, then its purpose and place. */
const unit = (page: Page, app: string) => page.getByRole('button', { name: new RegExp(`^${app} ?, `) });
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name, level: 1 });
const tryAgain = (page: Page) => page.getByRole('link', { name: 'Try again' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The page is interactive once the script has taken over the server's HTML. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await hydrated(page);
}

async function choose(page: Page, item: string) {
  await button(page, 'More').click();
  await button(page, item).click();
}

test.describe('beside the rack', () => {
  test.use(desktop);

  test('a rack is a named list of units, and one opens into a drawer', async ({ page }) => {
    await open(page, '/@ada');
    await expect(heading(page, 'Ada')).toBeVisible();
    const rack = page.getByRole('list', { name: 'What Ada runs, 9 apps' });
    await expect(rack.getByRole('button')).toHaveCount(9);
    await expect(rack.getByRole('button').first()).toHaveAccessibleName(/^Jellyfin ?, .*1 of 9/);

    await unit(page, 'Jellyfin').click();
    await expect(unit(page, 'Jellyfin')).toHaveAttribute('aria-expanded', 'true');
    const drawer = page.getByRole('region', { name: 'Jellyfin' });
    await expect(drawer).toContainText('Films for the weekend');
    await expect(drawer.getByRole('heading', { name: 'Jellyfin' })).toBeFocused();
    await expect(page).toHaveURL(/\?app=jellyfin$/);
  });

  test('keyboard only: open with Enter, close with Escape, focus returns to the unit', async ({ page }) => {
    await open(page, '/@ada');
    for (let presses = 0; presses < 40; presses += 1) {
      await page.keyboard.press('Tab');
      if (await unit(page, 'Jellyfin').evaluate((node) => node === document.activeElement)) break;
    }
    await expect(unit(page, 'Jellyfin')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Jellyfin' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Close')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Jellyfin' })).toBeHidden();
    await expect(unit(page, 'Jellyfin')).toBeFocused();
  });

  test('the close button returns focus to the unit', async ({ page }) => {
    await open(page, '/@ada');
    await unit(page, 'Immich').click();
    await button(page, 'Close').click();
    await expect(unit(page, 'Immich')).toBeFocused();
  });

  test('Back closes the drawer, and changing unit does not pile up history', async ({ page }) => {
    await open(page, '/about');
    await open(page, '/@ada');
    await unit(page, 'Jellyfin').click();
    await unit(page, 'Immich').click();
    await expect(page.getByRole('region', { name: 'Immich' })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/@ada$/);
    await expect(page.getByRole('region', { name: 'Immich' })).toBeHidden();
    await expect(unit(page, 'Immich')).toBeFocused();
  });

  test('a credit links to that rack, with its own saved title', async ({ page }) => {
    await open(page, '/@ada?app=immich');
    await page.getByRole('region', { name: 'Immich' }).getByRole('link', { name: 'Mara' }).click();
    await expect(heading(page, 'Mara')).toBeVisible();
    await expect(page).toHaveTitle('Mara (@mara) · Homelab');
    await expect(heading(page, 'Mara')).toBeFocused();
    await page.goBack();
    await expect(page).toHaveTitle('Ada (@ada) · Homelab');
  });

  test('a rack that takes its time still gets its title and focus', async ({ page, context }) => {
    await open(page, '/@ada?app=immich');
    await forceFailure(context, 'getRack', 'slow');
    await page.getByRole('region', { name: 'Immich' }).getByRole('link', { name: 'Mara' }).click();
    await expect(heading(page, 'Mara')).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveTitle('Mara (@mara) · Homelab');
    await expect(heading(page, 'Mara')).toBeFocused();
  });

  test('an app page that takes its time still gets its title', async ({ page, context }) => {
    await open(page, '/@ada?app=immich');
    await forceFailure(context, 'getApp', 'slow');
    await page.getByRole('region', { name: 'Immich' }).getByRole('link', { name: 'Immich' }).click();
    await expect(heading(page, 'Immich')).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveTitle('Immich · Homelab');
  });

  test('a comparison that takes its time still gets its title', async ({ page, context }) => {
    await signIn(context, 'kwame');
    await open(page, '/@ada');
    await forceFailure(context, 'compareRacks', 'slow');
    await page.getByRole('link', { name: 'Compare with mine' }).click();
    await expect(page).toHaveTitle(/and Ada compared · Homelab$/, { timeout: 15_000 });
  });

  test('moving between racks keeps the shell in place', async ({ page }) => {
    await open(page, '/@ada?app=immich');
    const header = page.getByRole('banner');
    await header.evaluate((node) => node.setAttribute('data-seen', 'yes'));
    await page.getByRole('region', { name: 'Immich' }).getByRole('link', { name: 'Mara' }).click();
    await expect(heading(page, 'Mara')).toBeVisible();
    await expect(header).toHaveAttribute('data-seen', 'yes');
  });

  test('the share dialog takes focus and gives it back, by Escape and by its button', async ({
    page,
    context,
  }) => {
    // The missing picture has its own test below.
    allowStatus(context, 404);
    await open(page, '/@ada');
    const share = button(page, 'Share');
    const dialog = page.getByRole('dialog', { name: 'Share this homelab' });
    for (const closeBy of ['Escape', 'button'] as const) {
      await share.press('Enter');
      await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();
      expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
      if (closeBy === 'Escape') await page.keyboard.press('Escape');
      else await dialog.getByRole('button', { name: 'Close' }).click();
      await expect(dialog).toBeHidden();
      await expect(share).toBeFocused();
    }
  });

  test('the picture in the share dialog is there to see and download', async ({ page }) => {
    await open(page, '/@ada');
    await button(page, 'Share').click();
    await expect(page.getByRole('img', { name: 'A drawing of what Ada runs' })).toHaveJSProperty(
      'naturalWidth',
      1200,
    );
  });

  test('the More menu closes when a choice is made, and focus returns from the report', async ({
    page,
    context,
  }) => {
    await signIn(context, 'chiara');
    await open(page, '/@ada');
    const more = button(page, 'More');
    await more.press('Enter');
    await expect(button(page, 'Report')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Report')).toBeHidden();
    await expect(more).toBeFocused();

    await choose(page, 'Report');
    const dialog = page.getByRole('dialog', { name: 'Report Ada' });
    await expect(dialog).toBeVisible();
    await expect(button(page, 'Mute')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(more).toBeFocused();
  });

  test('a visitor is offered sign-in links in place of follow and save', async ({ page }) => {
    await open(page, '/@ada?app=jellyfin');
    await expect(page.getByRole('link', { name: 'Follow' })).toHaveAttribute('href', /^\/sign-in\?next=/);
    await expect(page.getByRole('link', { name: 'Want to try' }).last()).toHaveAttribute('href', /sign-in/);
  });

  test('a visitor is told what the site is, after the rack', async ({ page }) => {
    await open(page, '/@ada');
    const make = page.getByRole('main').getByRole('link', { name: 'Make your homelab' });
    await expect(page.getByText('is where people show what they run')).toBeVisible();
    await expect(make).toHaveAttribute('href', '/');
    const rack = await page.getByRole('list', { name: /What Ada runs/ }).boundingBox();
    expect((await make.boundingBox())?.y).toBeGreaterThan((rack?.y ?? 0) + (rack?.height ?? 0));
  });

  test('someone signed in is not told what the site is', async ({ page, context }) => {
    await signIn(context, 'ada');
    await open(page, '/@mara');
    await expect(page.getByRole('link', { name: 'Make your homelab' })).toHaveCount(0);
  });

  test('follow changes its name, never gains a pressed state, and can be stopped', async ({
    page,
    context,
  }) => {
    await signIn(context, 'kwame');
    await open(page, '/@bo');
    const follow = button(page, 'Follow');
    await expect(follow).not.toHaveAttribute('aria-pressed');
    await follow.click();
    const following = button(page, 'Following');
    await expect(following).toBeVisible();
    await expect(following).not.toHaveAttribute('aria-pressed');
    await following.click();
    await expect(follow).toBeVisible();
  });

  test('mute can be undone, and focus goes back where it was', async ({ page, context }) => {
    await signIn(context, 'lena');
    await open(page, '/@jules');
    await choose(page, 'Mute');
    const message = page.getByRole('status').filter({ hasText: 'Jules is muted' });
    await expect(message).toContainText('They won’t know.');
    await button(page, 'More').focus();
    await message.getByRole('button', { name: 'Undo' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Jules is no longer muted')).toBeVisible();
    await expect(button(page, 'More')).toBeFocused();
  });

  test('a message does not follow to another rack', async ({ page, context }) => {
    await signIn(context, 'oskar');
    await open(page, '/@bo?app=adguard-home');
    await choose(page, 'Mute');
    await expect(page.getByText('Bo is muted.')).toBeVisible();
    await page.getByRole('region', { name: 'AdGuard Home' }).getByRole('link', { name: 'Jules' }).click();
    await expect(heading(page, 'Jules')).toBeVisible();
    await expect(page.getByText('Bo is muted.')).toBeHidden();
    await open(page, '/@bo');
    await choose(page, 'Unmute');
  });

  test('someone you block can be unblocked, and cannot be followed meanwhile', async ({ page, context }) => {
    await signIn(context, 'farah');
    await open(page, '/@liam');
    await choose(page, 'Block');
    await expect(page.getByText('Liam is blocked')).toBeVisible();
    await expect(button(page, 'Follow')).toBeHidden();
    await choose(page, 'Unblock');
    await expect(page.getByText('Liam is no longer blocked')).toBeVisible();
    await expect(button(page, 'Follow')).toBeVisible();
  });

  test('a session replaced in another tab is renewed without fuss', async ({ page, context }) => {
    await signIn(context, 'yusuf');
    await open(page, '/@ravi');
    await signIn(context, 'yusuf', { fresh: true });
    allowStatus(context, 403);
    await button(page, 'Follow').click();
    await expect(button(page, 'Following')).toBeVisible();
    await button(page, 'Following').click();
    await expect(button(page, 'Follow')).toBeVisible();
  });

  test('a change is never sent as a different person who signed in elsewhere', async ({ page, context }) => {
    await signIn(context, 'greta');
    await open(page, '/@ravi');
    await signIn(context, 'tariq', { fresh: true });
    // Safari's engine can go on sending the old cookie for a moment.
    await expect
      .poll(() => page.evaluate(async () => (await fetch('/v1/session')).text()))
      .toContain('"tariq"');
    allowStatus(context, 403);
    await button(page, 'Follow').click();
    await expect(page.getByText('That didn’t go through.')).toBeVisible();
    const following = await context.request.get('/v1/me/following');
    expect(JSON.stringify(await following.json())).not.toContain('"ravi"');
  });
});

test.describe('on a phone', () => {
  test.use(phone);

  test('a unit opens in a sheet that keeps focus, and Escape or Back closes it', async ({ page }) => {
    await open(page, '/@ada');
    const sheet = page.getByRole('dialog', { name: 'Jellyfin' });
    await unit(page, 'Jellyfin').click();
    await expect(sheet).toBeVisible();
    expect(await sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(unit(page, 'Jellyfin')).toBeFocused();

    await unit(page, 'Jellyfin').click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/@ada$/);
  });

  test('want to try can be undone from inside the sheet', async ({ page, context }) => {
    await signIn(context, 'noor');
    await open(page, '/@mara?app=immich');
    const sheet = page.getByRole('dialog', { name: 'Immich' });
    await sheet.getByRole('button', { name: 'Want to try' }).click();
    await expect(sheet.getByRole('link', { name: 'On your list' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Undo' }).click();
    await expect(sheet.getByText('Immich is off your list')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Want to try' })).toBeVisible();
  });

  test('saving from the sheet with a keyboard leaves focus inside it', async ({ page, context }) => {
    await signIn(context, 'meera');
    await open(page, '/@mara?app=immich');
    const sheet = page.getByRole('dialog', { name: 'Immich' });
    const holdsFocus = () => sheet.evaluate((node) => node.contains(document.activeElement));
    await sheet.getByRole('button', { name: 'Want to try' }).press('Enter');
    await expect(sheet.getByRole('link', { name: 'On your list' })).toBeVisible();
    // Undo first, so the list is put back whatever the next line finds.
    const afterSaving = await holdsFocus();
    await sheet.getByRole('button', { name: 'Undo' }).press('Enter');
    await expect(sheet.getByRole('button', { name: 'Want to try' })).toBeVisible();
    expect({ afterSaving, afterUndo: await holdsFocus() }).toEqual({ afterSaving: true, afterUndo: true });
  });
});

/** What a reader can tell about a page that will not show a rack. */
async function refusal(page: Page, path: string) {
  const response = await page.goto(path);
  await page.waitForLoadState('networkidle');
  // Leaving while the scripts still arrive would end them with an error.
  await hydrated(page);
  await expect(heading(page, 'There’s no homelab here')).toBeVisible();
  return {
    status: response?.status(),
    title: await page.title(),
    words: await page.getByRole('main').innerText(),
  };
}

test.describe('racks you may not see', () => {
  test('private, hidden, blocked and unknown all look the same', async ({ page, context, browser }) => {
    allowStatus(context, 404);

    // A moderator hides one. It stays hidden, so a second run finds it done already.
    const member = await browser.newContext({ baseURL });
    await signIn(member, 'zanele');
    const headers = async (of: typeof member) => {
      const session = (await (await of.request.get('/v1/session')).json()) as { csrfToken: string };
      return { origin: baseURL, 'X-CSRF-Token': session.csrfToken };
    };
    const reported = await member.request.post('/v1/reports', {
      data: { handle: 'bartek', reason: 'spam' },
      headers: { ...(await headers(member)), 'Idempotency-Key': crypto.randomUUID() },
    });
    if (reported.ok()) {
      const moderator = await browser.newContext({ baseURL });
      await signIn(moderator, 'rowan');
      const queue = (await (await moderator.request.get('/v1/moderation/reports')).json()) as {
        items: { id: string; status: string; about: { handle: string } }[];
      };
      const report = queue.items.find((one) => one.status === 'open' && one.about.handle === 'bartek');
      const decided = await moderator.request.post(`/v1/moderation/reports/${report?.id ?? ''}/decision`, {
        data: { action: 'hide-rack' },
        headers: await headers(moderator),
      });
      expect(decided.ok()).toBe(true);
      await moderator.close();
    } else expect(reported.status()).toBe(404);
    await member.close();

    const sofia = await browser.newContext({ baseURL });
    await signIn(sofia, 'sofia');
    const csrf = (await (await sofia.request.get('/v1/session')).json()) as { csrfToken: string };
    const asSofia = { headers: { origin: baseURL, 'X-CSRF-Token': csrf.csrfToken } };
    expect((await sofia.request.put('/v1/me/hidden/blocked/amara', asSofia)).ok()).toBe(true);

    try {
      await signIn(context, 'amara');
      const unknown = await refusal(page, '/@nobody-at-all');
      expect(unknown.status).toBe(404);
      expect(await refusal(page, '/@hugo'), 'private').toEqual(unknown);
      expect(await refusal(page, '/@bartek'), 'hidden').toEqual(unknown);
      expect(await refusal(page, '/@sofia'), 'blocked').toEqual(unknown);
    } finally {
      await sofia.request.delete('/v1/me/hidden/blocked/amara', asSofia);
      await sofia.close();
    }
  });
});

async function privateLink(context: BrowserContext) {
  await signIn(context, 'viktor');
  const mine = (await (await context.request.get('/v1/me/rack')).json()) as { linkKey: string };
  await context.clearCookies();
  return `/@viktor?key=${mine.linkKey}`;
}

test.describe('a link-only rack', () => {
  test.use(desktop);

  test('is not there without its key, or with a wrong one', async ({ page, context }) => {
    allowStatus(context, 404);
    for (const path of ['/@viktor', '/@viktor?key=wrong']) await refusal(page, path);
  });

  test('opens with its key, unadvertised, and offers neither follow nor compare', async ({
    page,
    context,
  }) => {
    const link = await privateLink(context);
    await signIn(context, 'chiara');
    await open(page, link);
    await expect(heading(page, 'Viktor')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
    await expect(button(page, 'Follow')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Compare with mine' })).toBeHidden();

    await unit(page, 'Jellyfin').click();
    await expect(page).toHaveURL(/key=/);
    await choose(page, 'Report');
    const dialog = page.getByRole('dialog', { name: 'Report Viktor' });
    await dialog.getByRole('radio', { name: 'It’s spam' }).check();
    await dialog.getByRole('button', { name: 'Send report' }).click();
    await expect(page.getByText('A person will look at this.')).toBeVisible();
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('keeps the key when a unit opens', async ({ page, context }) => {
      await page.goto(await privateLink(context));
      await unit(page, 'Jellyfin').click();
      await expect(page).toHaveURL(/key=.+&app=jellyfin|app=jellyfin.*key=/);
      await expect(page.getByRole('region', { name: 'Jellyfin' })).toBeVisible();
      await expect(heading(page, 'Viktor')).toBeVisible();
    });
  });
});

test.describe('without JavaScript', () => {
  test.use({ ...desktop, javaScriptEnabled: false });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 700 } });

    test('pressing an app lands on its details', async ({ page }) => {
      await page.goto('/@ada');
      await unit(page, 'Jellyfin').click();
      await expect(page.getByRole('region', { name: 'Jellyfin' }).getByRole('heading')).toBeInViewport();
    });
  });

  test('the rack reads, units open, and nothing that needs script is on show', async ({ page }) => {
    await page.goto('/@ada');
    await expect(heading(page, 'Ada')).toBeVisible();
    await unit(page, 'Jellyfin').click();
    await expect(page.getByRole('region', { name: 'Jellyfin' })).toContainText('Films for the weekend');
    await expect(button(page, 'Share')).toBeHidden();
    await expect(button(page, 'More')).toBeHidden();
    await expect(button(page, 'Close')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Follow' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Want to try' }).last()).toBeVisible();
  });
});

test.describe('trouble without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a failed page can be tried again', async ({ page, context }) => {
    const mend = await forceFailure(context, 'getRack', 500);
    await page.goto('/@ada?app=immich');
    await mend();
    await tryAgain(page).click();
    await expect(heading(page, 'Ada')).toBeVisible();
    await expect(page).toHaveURL('/@ada?app=immich');
  });

  test('a missing rack says so in the page title', async ({ page, context }) => {
    allowStatus(context, 404);
    await page.goto('/@nobody');
    await expect(page).toHaveTitle('There’s no homelab here · Homelab');
  });
});

const failures = [
  { failure: 500, status: 500, title: 'This page didn’t load' },
  { failure: 429, status: 429, title: 'Too many requests at once' },
  { failure: 'malformed', status: 502, title: 'This page didn’t load' },
  {
    failure: 'offline',
    status: 503,
    // With the real service it is the site's own server that finds no connection, and not the visitor.
    title: process.env.E2E_DATABASE_URL ? 'This page didn’t load' : 'You’re offline',
  },
] as const;

const follow = (page: Page) =>
  page.getByRole('region', { name: 'Immich' }).getByRole('link', { name: 'Mara' }).click();

test.describe('when the service fails', () => {
  for (const { failure, status, title } of failures) {
    test(`${failure} on arrival says so, and trying again brings the homelab`, async ({ page, context }) => {
      const mend = await forceFailure(context, 'getRack', failure);
      const response = await page.goto('/@ada');
      expect(response?.status()).toBe(status);
      await page.waitForLoadState('networkidle');
      await expect(heading(page, title)).toBeVisible();
      await expect(page).toHaveTitle(`${title} · Homelab`);
      await mend();
      await tryAgain(page).click();
      await expect(heading(page, 'Ada')).toBeVisible();
      await expect(heading(page, 'Ada')).toBeFocused();
    });
  }

  // A forced "offline" reaches the browser as a server error, so it has its own test below.
  for (const { failure, title } of failures.filter((one) => one.failure !== 'offline')) {
    test(`${failure} after moving within the app can be tried again`, async ({ page, context }) => {
      await open(page, '/@ada?app=immich');
      const mend = await forceFailure(context, 'getRack', failure);
      // The app reports the failure it was handed. The test below holds it to a clean console.
      allow(context, /ApiError: |MalformedResponseError: |^Error$/);
      await follow(page);
      await expect(heading(page, title)).toBeVisible({ timeout: 15_000 });
      await mend();
      await tryAgain(page).click();
      await expect(heading(page, 'Mara')).toBeVisible();
    });
  }

  // Firefox leaves the worker connected when told to be offline. With it, see offline.spec.ts.
  test.describe('before the service worker has its own copy', () => {
    test.use({ serviceWorkers: 'block' });

    test('losing the connection says so, and trying again brings the rack', async ({ page, context }) => {
      allow(
        context,
        /ERR_INTERNET_DISCONNECTED|OfflineError: |Loading failed for the module|WebKit encountered an internal error|blocked by Playwright|was preloaded using link preload but not used/,
      );
      await open(page, '/@ada?app=immich');
      await context.setOffline(true);
      await follow(page);
      await expect(heading(page, 'You’re offline')).toBeVisible({ timeout: 15_000 });
      await context.setOffline(false);
      await tryAgain(page).click();
      await expect(heading(page, 'Mara')).toBeVisible();
    });

    test('code lost on the way is asked for again', async ({ page, context }) => {
      allow(
        context,
        /ERR_FAILED|Loading failed for the module|Load failed|internal error|blocked by Playwright|Failed to fetch dynamically imported module|Importing a module script failed/,
      );
      let lost = 0;
      await page.route('**/assets/http-client*.js', (route) => {
        lost += 1;
        return lost === 1 ? route.abort() : route.continue();
      });
      await open(page, '/@ada?app=immich');
      await follow(page);
      const rack = heading(page, 'Mara');
      // Where a second try is not enough, the button loads the page afresh, with no need of that file.
      await expect(rack.or(tryAgain(page))).toBeVisible({ timeout: 15_000 });
      if (!(await rack.isVisible())) await tryAgain(page).click();
      await expect(rack).toBeVisible();
      expect(lost).toBeGreaterThan(0);
    });
  });

  test('a failure the page handles leaves the console clean', async ({ page, context }) => {
    await open(page, '/@ada?app=immich');
    // A server error is tried again first, so the screen itself receives it.
    await forceFailure(context, 'getRack', 500);
    await follow(page);
    await expect(heading(page, 'This page didn’t load')).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('a part of the sign-in page lost on the way', () => {
  test.use({ serviceWorkers: 'block' });

  test('the link is still said to have been sent, and where', async ({ page, context }) => {
    allow(
      context,
      /ERR_FAILED|Loading failed for the module|Load failed|internal error|blocked by Playwright|Failed to fetch dynamically imported module|Importing a module script failed/,
    );
    await page.route('**/assets/EmailSent*.js', (route) => route.abort());
    await open(page, '/sign-in');
    await page.getByRole('textbox', { name: 'Email address' }).fill('nobody@example.test');
    await button(page, 'Email me a sign-in link').click();
    await expect(page.getByText('nobody@example.test')).toBeVisible();
    await expect(button(page, 'Use a different address')).toBeVisible();
    await expect(heading(page, 'Sign in')).toBeVisible();
  });
});
